let isConnected = false, pollTimer = null, currentUnitCode = 7;

function switchTab(id, btn) {
  document.querySelectorAll('.tab-pane').forEach(p => p.style.display = 'none');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + id).style.display = 'block';
  if (btn) btn.classList.add('active');
}
function log(msg) {
  const box = document.getElementById('logBox');
  if (!box) return;
  box.textContent += `\n[${new Date().toTimeString().split(' ')[0]}] ${msg}`;
  box.scrollTop = box.scrollHeight;
}
function toHex(arr) {
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
}
function getBt() {
  return window.bluetoothSerial || (window.cordova && window.cordova.plugins && window.cordova.plugins.bluetoothSerial);
}
// Port aktif: FXA195 (USB) atau Viator (Bluetooth)
let activePort = null;
function getPort() {
  if (isConnected && activePort) return activePort;
  const sel = document.getElementById('btSelect');
  return (sel && sel.value === 'usb:fxa195') ? window.FXA195 : getBt();
}
function addUsbOption(keep) {
  const sel = document.getElementById('btSelect');
  if (!sel || !window.FXA195) return;
  if (!Array.from(sel.options || []).some(o => o.value === 'usb:fxa195')) {
    const opt = document.createElement('option');
    opt.value = 'usb:fxa195'; opt.textContent = 'E+H FXA195 (USB)';
    sel.appendChild(opt);
  }
  if (keep) sel.value = 'usb:fxa195';
}
function populateUnitSelect() {
  const sel = document.getElementById('selUnit');
  if (!sel) return;
  sel.innerHTML = '';
  // Daftar pilihan hanya unit yang umum; unit lain ditambahkan saat dipakai device
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 237, 145, 238, 239, 32, 33, 34, 35,
   44, 45, 47, 48, 49, 57, 40, 41, 43, 46, 16, 17, 138, 19, 131, 24, 75, 78, 92].forEach(ensureUnitOption);
}
function ensureUnitOption(code) {
  const sel = document.getElementById('selUnit');
  if (!sel || Array.from(sel.options || []).some(o => o.value === String(code))) return;
  const opt = document.createElement('option');
  opt.value = String(code); opt.textContent = window.HART_UNITS[code] || `U#${code}`;
  sel.appendChild(opt);
}
function refreshBtDevices(btn) {
  const bt = getBt();
  const keepUsb = (document.getElementById('btSelect') || {}).value === 'usb:fxa195';
  addUsbOption(keepUsb);
  if (!bt) { log('Bluetooth plugin ready on Android APK.'); btnResult(btn, 'err'); return; }
  btnWait(btn);
  bt.list(devices => {
    const sel = document.getElementById('btSelect');
    sel.innerHTML = '';
    devices.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.address || d.id; opt.textContent = `${d.name || 'Device'} (${opt.value})`;
      if ((d.name || '').toLowerCase().includes('viator')) opt.selected = true;
      sel.appendChild(opt);
    });
    addUsbOption(keepUsb);
    log(`Found ${devices.length} paired device(s).`);
    btnResult(btn, devices.length ? 'ok' : 'warn');
    if (btn) notify(`${devices.length} perangkat ter-pairing`, devices.length ? 'ok' : 'warn');
  }, err => { log('BT List Error: ' + JSON.stringify(err)); btnResult(btn, 'err'); if (btn) notify('Gagal membaca daftar Bluetooth', 'err'); });
}
function setConnState(state) {
  isConnected = state;
  if (!state) { clearTxQueue(); loopOnDisconnect(); }
  const badge = document.getElementById('connBadge'), btn = document.getElementById('btnConnect');
  badge.textContent = state ? 'CONNECTED' : 'DISCONNECTED';
  badge.className = state ? 'badge connected' : 'badge';
  btn.textContent = state ? 'Disconnect' : 'Connect';
  btn.className = state ? 'btn-danger' : 'btn-primary';
  if (!state && pollTimer) toggleLivePoll();
  if (state && !pollTimer) setTimeout(() => { if (!pollTimer) toggleLivePoll(); }, 1800);
}
function toggleConnect() {
  const bt = getPort();
  if (!bt) { log('Requires Android APK.'); return; }
  if (isConnected) { bt.disconnect(() => { setConnState(false); log('Disconnected.'); }, err => log('Err: ' + err)); return; }
  const addr = document.getElementById('btSelect').value;
  if (!addr) { log('Pilih Viator atau FXA195 dulu.'); return; }
  log(`Connecting to ${addr}...`);
  btnWait(document.getElementById('btnConnect'));
  bt.connect(addr, () => {
    activePort = bt; setConnState(true); log(`Connected: ${addr}`);
    btnResult(document.getElementById('btnConnect'), 'ok');
    bt.subscribeRawData(raw => window.HART.parseFrames(new Uint8Array(raw)).forEach(onHartFrame), err => { log('RX Error: ' + err); if (bt === window.FXA195) { setConnState(false); notify('Koneksi USB terputus', 'err'); } });
    window.HART.longAddr = null;
    setTimeout(scanHartDevice, 450); // Cmd 13/15/14/3 menyusul setelah balasan Cmd 0
  }, err => { setConnState(false); btnResult(document.getElementById('btnConnect'), 'err'); log('Connect failed: ' + JSON.stringify(err)); });
}
// HART half-duplex 1200 baud: hanya boleh satu request di jalur.
// Request berikutnya dikirim setelah balasan diterima atau timeout.
const HART_READ_CMDS = [0, 3, 13, 14, 15, 16, 20, 48];
let _txQueue = [], _txBusy = null;

function frameCmd(frame) {
  let i = 0;
  while (frame[i] === 0xFF) i++;
  return frame[i + ((frame[i] & 0x80) ? 6 : 2)];
}
function sendHartFrame(frameBytes, label) {
  const btn = window._activeBtn;
  if (!getPort() || !isConnected) { log('Not connected to Viator.'); btnResult(btn, 'err'); notify('Belum terhubung ke modem HART', 'err'); return; }
  const key = toHex(frameBytes), cmd = frameCmd(frameBytes);
  const btns = [];
  _txQueue = _txQueue.filter(j => { if (j.key !== key) return true; btns.push(...j.btns); return false; }); // buang duplikat yang masih antre
  if (btn) { btnWait(btn); btns.push(btn); }
  const isRead = HART_READ_CMDS.includes(cmd);
  const retries = (isRead && !String(label).startsWith('Scan Addr')) ? 2 : 0;
  _txQueue.push({ btns, frame: frameBytes, key, cmd, label, retries, timeout: isRead ? 1500 : 3000 });
  pumpTxQueue();
}
function pumpTxQueue() {
  if (_txBusy || !_txQueue.length || !isConnected) return;
  const job = _txQueue.shift();
  if (window._foundDevice && String(job.label).startsWith('Scan Addr')) { pumpTxQueue(); return; }
  // Frame yang dibuat sebelum alamat unik diketahui disusun ulang sebagai long frame
  const f = job.frame;
  if (job.cmd !== 0 && f[5] === 0x02 && window.HART.longAddr) {
    job.frame = window.HART.buildLongFrame(job.cmd, Array.from(f.slice(9, 9 + f[8])));
  }
  _txBusy = job;
  log(`TX (${job.label}): ${toHex(job.frame)}`);
  job.timer = setTimeout(() => finishTx(false), job.timeout);
  getPort().write(job.frame.buffer, () => {}, err => { log('TX Error: ' + err); finishTx(false); });
}
function finishTx(ok, respCode) {
  const job = _txBusy;
  if (!job) return;
  clearTimeout(job.timer);
  _txBusy = null;
  if (!ok) {
    window.HART.rxBuffer.length = 0; // buang sisa frame rusak
    if (job.retries > 0) { job.retries--; _txQueue.unshift(job); }
    else {
      log(`Tidak ada balasan: ${job.label}`);
      job.btns.forEach(b => btnResult(b, 'err'));
      if (job.cmd === 40) loopUnknown();
      if (job.btns.length) notify(`Tidak ada balasan: ${job.label}`, 'err');
    }
  } else if (job.btns.length) {
    // 0 = sukses, 8/14 = sukses dengan peringatan, selain itu ditolak device
    const state = respCode === 0 ? 'ok' : (respCode === 8 || respCode === 14) ? 'warn' : 'err';
    job.btns.forEach(b => btnResult(b, state));
    if (state !== 'ok') notify(`Cmd ${job.cmd}: ${hartErrorText(job.cmd, respCode)}`, state);
  }
  setTimeout(pumpTxQueue, 100);
}
function clearTxQueue() {
  [..._txQueue, _txBusy].forEach(j => j && j.btns.forEach(b => btnResult(b)));
  if (_txBusy) clearTimeout(_txBusy.timer);
  _txBusy = null; _txQueue = [];
  window.HART.rxBuffer.length = 0;
}
function onHartFrame(f) {
  if ((f.delim & 0x07) !== 0x06) return; // hanya balasan dari device (abaikan echo)
  try { handleHartFrame(f); } catch (e) { log('RX Error Cmd ' + f.cmd + ': ' + e.message); }
  updateLoopLock(f, _txBusy && _txBusy.cmd === f.cmd ? _txBusy : null);
  if (_txBusy && f.cmd === _txBusy.cmd) finishTx(f.respCode !== 32, f.respCode); // 32 = device busy
}
let _lastScanTs = 0;
function scanHartDevice() {
  window._hartSyncStep = 1;
  sendHartFrame(window.HART.buildShortFrame(0), 'Cmd 0 Read Unique ID');
  if (typeof pollTimer === 'undefined' || !pollTimer) {
    setTimeout(() => { if (typeof toggleLivePoll === 'function' && !pollTimer) toggleLivePoll(); }, 800);
  }
}
function readLiveVars() { sendHartFrame(window.HART.buildLongFrame(3), 'Cmd 3 Live PV/mA'); }
function readRange() { sendHartFrame(window.HART.buildLongFrame(15), 'Cmd 15 Read Range/Damp'); setTimeout(() => sendHartFrame(window.HART.buildLongFrame(14), 'Cmd 14 Read Sensor Limits'), 550); }
function writeTag() {
  const tag = document.getElementById('inTag').value.trim();
  if (!tag) { log('Enter Tag Name (max 8 chars).'); return; }
  const cfg = window.deviceConfig || {};
  if (!cfg.date) { log('Descriptor belum terbaca, tekan Refresh dulu.'); notify('Tekan Refresh dulu sebelum menulis Tag', 'warn'); return; }
  const payload = [...window.HART.encodePackedAscii(tag, 6), ...window.HART.encodePackedAscii(cfg.descriptor, 12), ...cfg.date];
  sendHartFrame(window.HART.buildLongFrame(18, payload), `Cmd 18 Write Tag=${tag.toUpperCase()}`);
  setTimeout(() => sendHartFrame(window.HART.buildLongFrame(13), 'Cmd 13 Read Tag'), 600);
}
function writeUnit() {
  const uCode = parseInt(document.getElementById('selUnit').value, 10);
  if (isNaN(uCode)) return;
  currentUnitCode = uCode;
  sendHartFrame(window.HART.buildLongFrame(44, [uCode]), `Cmd 44 Write Unit=${uCode}`);
  setTimeout(() => { readRange(); readLiveVars(); }, 650);
}
function writeRange() {
  const lrv = parseFloat(document.getElementById('inLrv').value), urv = parseFloat(document.getElementById('inUrv').value);
  if (isNaN(lrv) || isNaN(urv)) { log('Enter valid LRV & URV.'); return; }
  sendHartFrame(window.HART.buildLongFrame(35, [currentUnitCode, ...window.HART.floatToBytes(urv), ...window.HART.floatToBytes(lrv)]), `Cmd 35 LRV=${lrv}, URV=${urv}`);
  setTimeout(() => { readRange(); readLiveVars(); }, 650);
}
function writeDamping() {
  const damp = parseFloat(document.getElementById('inDamp').value);
  if (isNaN(damp) || damp < 0) { log('Enter valid damping (sec).'); return; }
  sendHartFrame(window.HART.buildLongFrame(34, window.HART.floatToBytes(damp)), `Cmd 34 Damping=${damp}s`);
  setTimeout(readRange, 600);
}
function zeroTrim() {
  if (!confirm('SENSOR ZERO TRIM (Cmd 43):\nPastikan transmitter terbuka ke atmosfer / 0 input. Lanjutkan?')) return;
  sendHartFrame(window.HART.buildLongFrame(43), 'Cmd 43 Sensor Zero Trim');
  setTimeout(readLiveVars, 700);
}
function applyLowerSpan() {
  if (!confirm('APPLY LOWER RANGE (Cmd 37):\nJadikan input saat ini sebagai titik LRV (4.000 mA)?')) return;
  sendHartFrame(window.HART.buildLongFrame(37), 'Cmd 37 Set Lower Range (4mA)');
  setTimeout(() => { readRange(); readLiveVars(); }, 700);
}
function applyUpperSpan() {
  if (!confirm('APPLY UPPER SPAN (Cmd 36):\nJadikan input saat ini sebagai titik URV (20.000 mA)?')) return;
  sendHartFrame(window.HART.buildLongFrame(36), 'Cmd 36 Set Upper Span (20mA)');
  setTimeout(() => { readRange(); readLiveVars(); }, 700);
}
function setFixedMa(ma) {
  if (isConnected && ma > 0) {
    if (!_loop.locked && !confirm(`LOOP TEST ${ma} mA\nPastikan controller sudah mode MANUAL dan interlock aman. Lanjutkan?`)) return;
    loopLockNow(ma);
  }
  sendHartFrame(window.HART.buildLongFrame(40, window.HART.floatToBytes(ma)), ma === 0 ? 'Cmd 40 Release Loop' : `Cmd 40 Fixed ${ma}mA`);
}
function setCustomMa() {
  const v = parseFloat(document.getElementById('inCustomMa').value);
  if (isNaN(v) || v < 3.6 || v > 22.0) { log('Enter mA between 3.6 and 22.0'); return; }
  setFixedMa(v);
}
function deviceReset() {
  if (!confirm('Send Soft Reset (Cmd 42) to transmitter?')) return;
  sendHartFrame(window.HART.buildLongFrame(42), 'Cmd 42 Device Reset');
}
function toggleLivePoll() {
  const btn = document.getElementById('btnPoll');
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; btn.textContent = 'Live: OFF'; btn.className = 'btn-outline'; }
  else {
    if (!isConnected) { log('Connect Viator first.'); return; }
    readLiveVars(); pollTimer = setInterval(readLiveVars, 1500); btn.textContent = 'Live: ON'; btn.className = 'btn-green';
  }
}
function handleHartFrame(f) {
  log(`RX Cmd ${f.cmd} [Resp:${f.respCode}]: ${toHex(f.data)}`);
  if (f.cmd === 0 && f.data.length >= 12) {
    const mfrId = f.data[1], devType = f.data[2];
    window.HART.longAddr = [0x80 | (mfrId & 0x3F), devType, f.data[9], f.data[10], f.data[11]];
    document.getElementById('devMfr').textContent = window.HART_MFR[mfrId] || `Mfr #${mfrId}`;
    setTimeout(() => sendHartFrame(window.HART.buildLongFrame(13), 'Cmd 13 Tag'), 350);
    setTimeout(readRange, 700);
    setTimeout(readLiveVars, 1050);
  }
  if (f.cmd === 13 && f.data.length >= 6) {
    const tag8 = window.HART.decodePackedAscii(f.data.slice(0, 6)).trim().slice(0, 8);
    const inTag = document.getElementById("inTag");
    if (inTag) {
      inTag.value = tag8;
      if (window.syncTrexBaseline) window.syncTrexBaseline();
    }
    const hdrTag = document.getElementById("devTag") || document.getElementById("tagRead");
    if (hdrTag) hdrTag.textContent = tag8 || "---";
  }

  if (f.cmd === 3 && f.data.length >= 9) {
    const ma = window.HART.bytesToFloat(f.data[0], f.data[1], f.data[2], f.data[3]);
    currentUnitCode = f.data[4];
    const pv = window.HART.bytesToFloat(f.data[5], f.data[6], f.data[7], f.data[8]);
    document.getElementById('pvVal').textContent = pv.toFixed(3);
    document.getElementById('pvUnit').textContent = window.HART_UNITS[currentUnitCode] || `U#${currentUnitCode}`;
    if (window.forceSyncSelectUI && !document.getElementById('btnDiscardTrex')?.style.display.includes('inline')) { window.forceSyncSelectUI('selUnit', currentUnitCode); if (window.syncTrexBaseline) window.syncTrexBaseline(); }
    document.getElementById('maVal').textContent = `${ma.toFixed(3)} mA`;
    if (typeof updateLoopBar === 'function') updateLoopBar(ma);
    document.getElementById('pctVal').textContent = `${(((ma - 4) / 16) * 100).toFixed(2)} %`;
    if (f.data.length >= 14) {
      const svU = window.HART_UNITS[f.data[9]] || '';
      const sv = window.HART.bytesToFloat(f.data[10], f.data[11], f.data[12], f.data[13]);
      document.getElementById('svVal').textContent = `${sv.toFixed(2)} ${svU}`;
    }
  }
  if (f.cmd === 15 && f.data.length >= 15) {
    currentUnitCode = f.data[2];
    const urv = window.HART.bytesToFloat(f.data[3], f.data[4], f.data[5], f.data[6]);
    const lrv = window.HART.bytesToFloat(f.data[7], f.data[8], f.data[9], f.data[10]);
    const damp = window.HART.bytesToFloat(f.data[11], f.data[12], f.data[13], f.data[14]);
    const u = window.HART_UNITS[currentUnitCode] || '';
    document.getElementById('lrvRead').textContent = `${lrv.toFixed(3)} ${u}`;
    document.getElementById('urvRead').textContent = `${urv.toFixed(3)} ${u}`;
    const tf=f.data[1];const el=document.getElementById('tfRead');if(el)el.textContent=tf===1?'SQUARE ROOT':'LINEAR';document.getElementById('dampRead').textContent = `${damp.toFixed(2)} s`;
    document.getElementById('inLrv').value = lrv;
    document.getElementById('inUrv').value = urv;
    document.getElementById('inDamp').value = damp;
    if (window.forceSyncSelectUI) window.forceSyncSelectUI('selUnit', currentUnitCode);
    if (window.forceSyncSelectUI && (tf === 0 || tf === 1)) window.forceSyncSelectUI('selTF', tf);
    if (window.syncTrexBaseline) window.syncTrexBaseline();
  }

  // Cmd 14: [0-2] serial sensor, [3] unit, [4-7] USL, [8-11] LSL, [12-15] min span
  if (f.cmd === 14 && f.data.length >= 16) {
    const d = f.data;
    const flt = i => window.HART.bytesToFloat(d[i], d[i + 1], d[i + 2], d[i + 3]);
    const fmt = v => Number.isFinite(v) ? v.toFixed(2) : '---';
    const sUnit = window.HART_UNITS[d[3]] || `U#${d[3]}`;
    const usl = flt(4), lsl = flt(8), minSpan = flt(12);
    const uslEl = document.getElementById('uslRead');
    const spanEl = document.getElementById('minSpanRead');
    if (uslEl) uslEl.textContent = `${fmt(lsl)} / ${fmt(usl)} ${sUnit}`;
    if (spanEl) spanEl.textContent = `${fmt(minSpan)} ${sUnit}`;
  }

}
document.addEventListener('deviceready', () => { populateUnitSelect(); refreshBtDevices(); }, false);
window.addEventListener('load', () => { populateUnitSelect(); setTimeout(refreshBtDevices, 800); });

function writeTransferFunc() {
  const c = parseInt(document.getElementById('selTF').value, 10);
  sendHartFrame(window.HART.buildLongFrame(47, [c]), 'Cmd 47 TransferFunc=' + c);
  setTimeout(readRange, 600);
}


window.forceSyncSelectUI = function(id, val) {
  const sel = document.getElementById(id);
  if (!sel) return;
  if (id === 'selUnit') ensureUnitOption(val);
  sel.value = String(val);
  sel.dispatchEvent(new Event('change'));
  const wrap = sel.nextElementSibling;
  if (wrap && wrap.classList.contains('cdd-wrap')) {
    const btn = wrap.querySelector('.cdd-btn');
    const opt = Array.from(sel.options).find(o => o.value === String(val));
    if (btn && opt) btn.textContent = opt.textContent;
  }
};

// Satu tombol Refresh: terhubung = baca ulang transmitter, belum = perbarui daftar Bluetooth
function smartRefresh() {
  const btn = window._activeBtn;
  if (!isConnected) { notify('Memperbarui daftar Bluetooth...', 'info'); refreshBtDevices(btn); return; }
  const discard = document.getElementById('btnDiscardTrex');
  if (discard && discard.style.display.includes('inline')) {
    if (!confirm('Ada perubahan yang belum di-SEND. Buang dan baca ulang dari transmitter?')) return;
    window.discardConfigChanges();
  }
  notify('Membaca ulang data transmitter...', 'info');
  const longTag = document.getElementById('inLongTag');
  if (longTag) longTag.value = '';
  window._activeBtn = btn; // tombol menunggu semua command di bawah selesai
  scanHartDevice();
  [13, 20, 15, 14, 3].forEach(cmd => sendHartFrame(window.HART.buildLongFrame(cmd), `Cmd ${cmd} Refresh`));
}

window.addEventListener('load', () => {
  setTimeout(() => { window.dispatchEvent(new Event('resize')); }, 250);
  setTimeout(() => { window.dispatchEvent(new Event('resize')); }, 900);
});


window.resetAllDeviceUI = function() {
  window._tag13Tried = false;
  window._tag20Tried = false;
  _pollTick = 0;
  window._ltagDone = false;
  window._hartSyncStep = 0;
  const dashIds = [
    'pvVal', 'pvUnit', 'maVal', 'pctVal', 'lrvRead', 'urvRead',
    'svVal', 'tvVal', 'qvVal', 'dampRead', 'uslRead', 'minSpanRead', 'tfRead'
  ];
  dashIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '---';
  });
  const mfrEl = document.getElementById('devMfr');
  if (mfrEl) mfrEl.textContent = 'No Device';
  const tagEl = document.getElementById('devTag');
  if (tagEl) tagEl.textContent = 'TAG: ---';
  const ltagEl = document.getElementById('longTagRead');
  if (ltagEl) ltagEl.textContent = '';

  const inputIds = ['inTag', 'inLongTag', 'inLrv', 'inUrv', 'inDamp', 'inPollAddr'];
  inputIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  if (typeof updateLoopBar === 'function') updateLoopBar(4);
  if (typeof clearTrendChart === 'function') clearTrendChart();
  if (typeof trendData !== 'undefined') trendData.length = 0;
  if (window.discardConfigChanges) window.discardConfigChanges();
  if (window.syncTrexBaseline) window.syncTrexBaseline();
};

window.addEventListener('load', () => {
  setTimeout(() => { window.dispatchEvent(new Event('resize')); }, 250);
  setTimeout(() => { window.dispatchEvent(new Event('resize')); }, 900);
});

(function _watchDisconnectObserver() {
  const st = document.getElementById('btStatus');
  if (!st) return;
  new MutationObserver(() => {
    if (st.textContent.toUpperCase().includes('DISCONNECTED')) {
      if (window.resetAllDeviceUI) window.resetAllDeviceUI();
    }
  }).observe(st, { childList: true, characterData: true, subtree: true });
})();

(function _disconnectClickHook() {
  document.addEventListener('click', function(e) {
    const btn = e.target.closest('button');
    if (btn && btn.textContent.trim().toLowerCase() === 'disconnect') {
      setTimeout(() => { if (window.resetAllDeviceUI) window.resetAllDeviceUI(); }, 50);
    }
  }, true);
})();

// ===== Feedback tombol: tekan = nyala biru, kuning = menunggu, hijau = sukses, merah = gagal =====
function notify(msg, type) { if (typeof showToast === 'function') showToast(msg, type); }
function btnWait(btn) {
  if (!btn) return;
  clearTimeout(btn._fbTmr);
  btn._fbCount = (btn._fbCount || 0) + 1;
  btn._fbWorst = btn._fbWorst || 'ok';
  btn.classList.remove('fb-ok', 'fb-warn', 'fb-err');
  btn.classList.add('fb-wait');
}
// state kosong = batalkan tanpa warna
function btnResult(btn, state) {
  if (!btn) return;
  const rank = { ok: 0, warn: 1, err: 2 };
  if (state && rank[state] > rank[btn._fbWorst || 'ok']) btn._fbWorst = state;
  if (state && btn._fbCount > 1) { btn._fbCount--; return; } // tunggu command lain dari tombol ini
  const final = state ? (btn._fbWorst || state) : '';
  btn._fbCount = 0; btn._fbWorst = 'ok';
  clearTimeout(btn._fbTmr);
  btn.classList.remove('fb-wait', 'fb-ok', 'fb-warn', 'fb-err');
  if (!final) return;
  btn.classList.add('fb-' + final);
  btn._fbTmr = setTimeout(() => btn.classList.remove('fb-' + final), 1800);
}
(function initButtonFeedback() {
  if (!document.head) return;
  const css = document.createElement('style');
  css.textContent = `
    button{transition:transform .1s,box-shadow .2s,filter .2s;-webkit-tap-highlight-color:transparent}
    button:active,button.fb-tap{transform:scale(.95);filter:brightness(1.6);box-shadow:0 0 14px rgba(56,189,248,.9)!important}
    button.fb-wait{box-shadow:0 0 0 2px #f59e0b,0 0 16px #f59e0b!important;animation:fbPulse .8s infinite alternate}
    button.fb-ok{box-shadow:0 0 0 2px #10b981,0 0 18px #10b981!important}
    button.fb-warn{box-shadow:0 0 0 2px #facc15,0 0 18px #facc15!important}
    button.fb-err{box-shadow:0 0 0 2px #ef4444,0 0 18px #ef4444!important}
    @keyframes fbPulse{from{filter:brightness(1)}to{filter:brightness(1.55)}}`;
  document.head.appendChild(css);
  // capture: jalan sebelum onclick, supaya sendHartFrame tahu tombol asalnya
  document.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    btn.classList.add('fb-tap');
    setTimeout(() => btn.classList.remove('fb-tap'), 180);
    window._activeBtn = btn;
    setTimeout(() => { window._activeBtn = null; }, 0);
  }, true);
})();

// ===== Indikator kunci loop test: tetap tampil sampai loop di-RELEASE =====
const svgIcon = d => `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-0.12em;margin-right:5px">${d}</svg>`;
const SVG_LOCK = svgIcon('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>');
const SVG_WARN = svgIcon('<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>');
// Lampu hanya padam setelah RELEASE dikonfirmasi (atau device menolak perintah kunci)
let _loop = { locked: false, ma: null, confirmed: null, unknown: false };
function loopLockNow(ma) {
  _loop.locked = true; _loop.ma = ma; _loop.unknown = false;
  loopMarkButton(ma);
  loopRender();
}
// Hanya satu tombol release yang tampil: di banner saat terkunci, di tab CALIBRATE saat tidak
function loopCalibRelease(show) {
  const b = document.querySelector('#tab-calib button[onclick="setFixedMa(0)"]');
  if (b) b.style.display = show ? '' : 'none';
}
function loopBannerShow(text, icon = SVG_LOCK) {
  const b = document.getElementById('loopBanner'), t = document.getElementById('loopBannerTxt');
  if (t) t.innerHTML = icon + text; // text hanya teks tetap dan angka
  if (b) b.style.display = 'flex';
  loopCalibRelease(false);
}
function loopMarkButton(ma) {
  document.querySelectorAll('button[onclick^="setFixedMa("], button[onclick="setCustomMa()"]').forEach(b => b.classList.remove('loop-locked'));
  if (ma === null) return;
  const chip = [4, 8, 12, 16, 20].find(v => Math.abs(v - ma) < 0.005);
  const btn = document.querySelector(chip ? `.chip[onclick="setFixedMa(${chip})"]` : 'button[onclick="setCustomMa()"]');
  if (btn) btn.classList.add('loop-locked');
}
function loopRender() {
  if (_loop.unknown) { loopBannerShow('STATUS LOOP TIDAK PASTI - tekan RELEASE', SVG_WARN); return; }
  const ma = _loop.ma;
  const maEl = document.getElementById('maVal'), pctEl = document.getElementById('pctVal');
  if (!Number.isFinite(ma)) { loopBannerShow('LOOP TERKUNCI'); return; }
  const pct = (((ma - 4) / 16) * 100).toFixed(2);
  loopBannerShow(`LOOP TERKUNCI: ${ma.toFixed(3)} mA • ${pct} %`);
  if (maEl) maEl.innerHTML = `${SVG_LOCK}${ma.toFixed(3)} mA`;
  if (pctEl) pctEl.innerHTML = `${SVG_LOCK}${pct} %`;
  if (typeof updateLoopBar === 'function') updateLoopBar(ma);
}
function loopRelease() {
  _loop = { locked: false, ma: null, confirmed: null, unknown: false };
  const b = document.getElementById('loopBanner');
  if (b) b.style.display = 'none';
  loopCalibRelease(true);
  loopMarkButton(null);
  ['maVal', 'pctVal'].forEach(id => { const e = document.getElementById(id); if (e) e.textContent = e.textContent; }); // membuang ikon SVG
}
function loopUnknown() { _loop.unknown = true; loopBannerShow('STATUS LOOP TIDAK PASTI - tekan RELEASE', SVG_WARN); }
function loopOnDisconnect() {
  if (!_loop.locked) return;
  loopBannerShow('TERPUTUS - loop mungkin masih terkunci. Connect lagi lalu RELEASE', SVG_WARN);
}
function updateLoopLock(f, req) {
  if (f.respCode & 0x80) return; // error komunikasi: status byte tidak valid
  const flt = () => window.HART.bytesToFloat(f.data[0], f.data[1], f.data[2], f.data[3]);
  if (f.cmd === 40 && req) {
    if (f.respCode === 32) return; // busy: ditangani sebagai tidak ada balasan
    const at = (req.frame[5] & 0x80) ? 13 : 9;
    const asked = window.HART.bytesToFloat(...req.frame.slice(at, at + 4));
    if ([2, 3, 4, 5, 6, 7, 9, 11, 16, 64].includes(f.respCode)) { // ditolak device
      if (asked === 0) return; // RELEASE ditolak: tetap terkunci
      if (_loop.confirmed === null) loopRelease(); else loopLockNow(_loop.confirmed);
      return;
    }
    if (asked === 0) { loopRelease(); return; }
    loopLockNow(f.data.length >= 4 ? flt() : asked);
    _loop.confirmed = _loop.ma;
    return;
  }
  // loop sudah terkunci dari sebelumnya (mis. aplikasi dibuka ulang)
  if (!_loop.locked && (f.devStatus & 0x08) && f.cmd === 3 && f.data.length >= 9) {
    loopLockNow(flt()); _loop.confirmed = _loop.ma;
    return;
  }
  if (_loop.locked) loopRender();
}
(function initLoopStyle() {
  if (!document.head) return;
  const css = document.createElement('style');
  css.textContent = '#loopBanner{position:sticky;top:30px;z-index:600;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}button.loop-locked{background:#f59e0b!important;color:#0f172a!important;border-color:#fbbf24!important;box-shadow:0 0 14px #f59e0b!important}';
  document.head.appendChild(css);
})();
