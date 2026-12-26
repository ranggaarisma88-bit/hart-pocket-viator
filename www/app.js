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
function populateUnitSelect() {
  const sel = document.getElementById('selUnit');
  if (!sel) return;
  sel.innerHTML = '';
  Object.entries(window.HART_UNITS).forEach(([code, name]) => {
    const opt = document.createElement('option');
    opt.value = code; opt.textContent = `${name}`;
    sel.appendChild(opt);
  });
}
function refreshBtDevices() {
  const bt = getBt();
  if (!bt) { log('Bluetooth plugin ready on Android APK.'); return; }
  bt.list(devices => {
    const sel = document.getElementById('btSelect');
    sel.innerHTML = '';
    devices.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.address || d.id; opt.textContent = `${d.name || 'Device'} (${opt.value})`;
      if ((d.name || '').toLowerCase().includes('viator')) opt.selected = true;
      sel.appendChild(opt);
    });
    log(`Found ${devices.length} paired device(s).`);
  }, err => log('BT List Error: ' + JSON.stringify(err)));
}
function setConnState(state) {
  isConnected = state;
  const badge = document.getElementById('connBadge'), btn = document.getElementById('btnConnect');
  badge.textContent = state ? 'CONNECTED' : 'DISCONNECTED';
  badge.className = state ? 'badge connected' : 'badge';
  btn.textContent = state ? 'Disconnect' : 'Connect';
  btn.className = state ? 'btn-danger' : 'btn-primary';
  if (!state && pollTimer) toggleLivePoll();
  if (state && !pollTimer) setTimeout(() => { if (!pollTimer) toggleLivePoll(); }, 1800);
}
function toggleConnect() {
  const bt = getBt();
  if (!bt) { log('Requires Android APK.'); return; }
  if (isConnected) { bt.disconnect(() => { setConnState(false); log('Disconnected.'); }, err => log('Err: ' + err)); return; }
  const addr = document.getElementById('btSelect').value;
  if (!addr) { log('Select MACTekViator0894 first.'); return; }
  log(`Connecting to ${addr}...`);
  bt.connect(addr, () => {
    setConnState(true); log('Connected to Viator!');
    bt.subscribeRawData(raw => window.HART.parseFrames(new Uint8Array(raw)).forEach(handleHartFrame), err => log('RX Error: ' + err));
    setTimeout(() => { scanHartDevice(); setTimeout(readRange, 550); setTimeout(() => sendHartFrame(window.HART.buildLongFrame(13), "Cmd 13 Read Tag"), 1100); setTimeout(() => sendHartFrame(window.HART.buildLongFrame(20), "Cmd 20 Read Long Tag"), 1600); }, 450);
  }, err => { setConnState(false); log('Connect failed: ' + JSON.stringify(err)); });
}
function sendHartFrame(frameBytes, label) {
  const bt = getBt();
  if (!bt || !isConnected) { log('Not connected to Viator.'); return; }
  log(`TX (${label}): ${toHex(frameBytes)}`);
  bt.write(frameBytes.buffer, () => {}, err => log('TX Error: ' + err));
}
let _lastScanTs = 0;
function scanHartDevice() {
  const wasPolling = typeof pollTimer !== 'undefined' && pollTimer !== null;
  if (wasPolling && typeof toggleLivePoll === 'function') toggleLivePoll();
  sendHartFrame(window.HART.buildShortFrame(0), 'Cmd 0 Read Unique ID');
  setTimeout(() => sendHartFrame(window.HART.buildLongFrame(15), 'Cmd 15 Read Range/Damp'), 750);
  setTimeout(() => sendHartFrame(window.HART.buildLongFrame(14), 'Cmd 14 Read Sensor Limits'), 1550);
  setTimeout(() => sendHartFrame(window.HART.buildLongFrame(13), 'Cmd 13 Read Tag/Desc'), 2350);
  setTimeout(() => sendHartFrame(window.HART.buildLongFrame(20), 'Cmd 20 Read Long Tag'), 3150);
  setTimeout(() => {
    const uslEl = document.getElementById('uslRead');
    if (uslEl && uslEl.textContent.trim() === '---') {
      sendHartFrame(window.HART.buildLongFrame(14), 'Cmd 14 Retry Sensor Limits');
    }
  }, 3950);
  setTimeout(() => {
    if (wasPolling && typeof toggleLivePoll === 'function' && !pollTimer) toggleLivePoll();
  }, 4600);
}
function readLiveVars() { sendHartFrame(window.HART.buildLongFrame(3), 'Cmd 3 Live PV/mA'); }
function readRange() { sendHartFrame(window.HART.buildLongFrame(15), 'Cmd 15 Read Range/Damp'); setTimeout(() => sendHartFrame(window.HART.buildLongFrame(14), 'Cmd 14 Read Sensor Limits'), 550); }
function writeTag() {
  const tag = document.getElementById('inTag').value.trim();
  if (!tag) { log('Enter Tag Name (max 8 chars).'); return; }
  const payload = [...window.HART.encodePackedAscii(tag, 6), ...window.HART.encodePackedAscii('FIELD CAL', 12), 24, 12, 126];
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
    const tag8 = window.HART.unpackAscii(f.data.slice(0, 6)).trim().slice(0, 8);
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

  if (f.cmd === 14 && f.data.length >= 16) {
    const sUnit = window.HART_UNITS[f.data[3]] || "";
    const usl = window.HART.bytesToFloat([f.data[4], f.data[5], f.data[6], f.data[7]]);
    const lsl = window.HART.bytesToFloat([f.data[8], f.data[9], f.data[10], f.data[11]]);
    const minSpan = window.HART.bytesToFloat([f.data[12], f.data[13], f.data[14], f.data[15]]);
    const uslEl = document.getElementById("uslRead");
    const spanEl = document.getElementById("minSpanRead");
    if (uslEl) uslEl.textContent = `${lsl.toFixed(2)} / ${usl.toFixed(2)} ${sUnit}`.trim();
    if (spanEl) spanEl.textContent = (!isNaN(minSpan) && isFinite(minSpan) && minSpan >= 0) ? `${minSpan.toFixed(2)} ${sUnit}`.trim() : '---';
  }

}
document.addEventListener('deviceready', () => { populateUnitSelect(); refreshBtDevices(); }, false);
window.addEventListener('load', () => { populateUnitSelect(); setTimeout(refreshBtDevices, 800); });

function writeTransferFunc() {
  const c = parseInt(document.getElementById('selTf').value, 10);
  sendHartFrame(window.HART.buildLongFrame(47, [c]), 'Cmd 47 TransferFunc=' + c);
  setTimeout(readRange, 600);
}


window.forceSyncSelectUI = function(id, val) {
  const sel = document.getElementById(id);
  if (!sel) return;
  sel.value = String(val);
  sel.dispatchEvent(new Event('change'));
  const wrap = sel.nextElementSibling;
  if (wrap && wrap.classList.contains('cdd-wrap')) {
    const btn = wrap.querySelector('.cdd-btn');
    const opt = Array.from(sel.options).find(o => o.value === String(val));
    if (btn && opt) btn.textContent = opt.textContent;
  }
};

function smartRefresh() {
  const st = document.getElementById('btStatus');
  const isConn = st && st.textContent.toUpperCase().includes('CONNECTED') && !st.textContent.toUpperCase().includes('DISCONNECTED');
  if (isConn) {
    if (typeof showToast === 'function') showToast('Refreshing HART device parameters...');
    scanHartDevice();
  } else {
    if (typeof refreshBTDevices === 'function') refreshBTDevices();
  }
}


window.addEventListener('load', () => {
  setTimeout(() => { window.dispatchEvent(new Event('resize')); }, 250);
  setTimeout(() => { window.dispatchEvent(new Event('resize')); }, 900);
});


window.resetAllDeviceUI = function() {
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
