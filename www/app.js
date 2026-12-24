let isConnected = false, pollTimer = null, currentUnitCode = 7;

function log(msg) {
  const box = document.getElementById('logBox');
  box.textContent += `\n[${new Date().toTimeString().split(' ')[0]}] ${msg}`;
  box.scrollTop = box.scrollHeight;
}
function toHex(arr) {
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
}
function getBt() {
  return window.bluetoothSerial || (window.cordova && window.cordova.plugins && window.cordova.plugins.bluetoothSerial);
}
function refreshBtDevices() {
  const bt = getBt();
  if (!bt) { log('Bluetooth plugin ready on Android APK.'); return; }
  bt.list(devices => {
    const sel = document.getElementById('btSelect');
    sel.innerHTML = '';
    devices.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.address || d.id;
      opt.textContent = `${d.name || 'Device'} (${opt.value})`;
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
}
function toggleConnect() {
  const bt = getBt();
  if (!bt) { log('Requires Android APK.'); return; }
  if (isConnected) { bt.disconnect(() => { setConnState(false); log('Disconnected.'); }, err => log('Err: ' + err)); return; }
  const addr = document.getElementById('btSelect').value;
  if (!addr) { log('Select MACTekViator0894 first.'); return; }
  log(`Connecting to ${addr}...`);
  bt.connect(addr, () => {
    setConnState(true);
    log('Connected! Listening for HART frames...');
    bt.subscribeRawData(raw => window.HART.parseFrames(new Uint8Array(raw)).forEach(handleHartFrame), err => log('RX Error: ' + err));
    setTimeout(scanHartDevice, 450);
  }, err => { setConnState(false); log('Connect failed: ' + JSON.stringify(err)); });
}
function sendHartFrame(frameBytes, label) {
  const bt = getBt();
  if (!bt || !isConnected) { log('Not connected to Viator.'); return; }
  log(`TX (${label}): ${toHex(frameBytes)}`);
  bt.write(frameBytes.buffer, () => {}, err => log('TX Error: ' + err));
}
function scanHartDevice() { sendHartFrame(window.HART.buildShortFrame(0), 'Cmd 0 Identity'); }
function readLiveVars() { sendHartFrame(window.HART.buildLongFrame(3), 'Cmd 3 Live PV/mA'); }
function readRange() { sendHartFrame(window.HART.buildLongFrame(15), 'Cmd 15 Read Range'); }
function writeRange() {
  const lrv = parseFloat(document.getElementById('inLrv').value), urv = parseFloat(document.getElementById('inUrv').value);
  if (isNaN(lrv) || isNaN(urv)) { log('Enter valid LRV & URV.'); return; }
  sendHartFrame(window.HART.buildLongFrame(35, [currentUnitCode, ...window.HART.floatToBytes(urv), ...window.HART.floatToBytes(lrv)]), `Cmd 35 LRV=${lrv}, URV=${urv}`);
  setTimeout(readRange, 650);
}
function setFixedMa(ma) {
  sendHartFrame(window.HART.buildLongFrame(40, window.HART.floatToBytes(ma)), ma === 0 ? 'Cmd 40 Release Loop' : `Cmd 40 Fixed ${ma}mA`);
}
function zeroTrim() {
  if (!confirm("SENSOR ZERO TRIM (Cmd 43):\nPastikan pressure transmitter terbuka ke atmosfer / equalized (0 press). Lanjutkan?")) return;
  sendHartFrame(window.HART.buildLongFrame(43), "Cmd 43 Sensor Zero Trim");
  setTimeout(readLiveVars, 700);
}
function zeroShiftLrv() {
  if (!confirm("ZERO SHIFT TO 4mA (Cmd 37):\nJadikan tekanan yang terbaca saat ini sebagai titik LRV (4.000 mA)?")) return;
  sendHartFrame(window.HART.buildLongFrame(37), "Cmd 37 Set PV Lower Range");
  setTimeout(() => { readRange(); readLiveVars(); }, 700);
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
  if (f.cmd === 13 && f.data.length >= 6) document.getElementById('devTag').textContent = `TAG: ${window.HART.decodePackedAscii(f.data.slice(0, 6)) || 'UNTAGGED'}`;
  if (f.cmd === 3 && f.data.length >= 9) {
    const ma = window.HART.bytesToFloat(f.data[0], f.data[1], f.data[2], f.data[3]);
    currentUnitCode = f.data[4];
    const pv = window.HART.bytesToFloat(f.data[5], f.data[6], f.data[7], f.data[8]);
    document.getElementById('pvVal').textContent = pv.toFixed(3);
    document.getElementById('pvUnit').textContent = window.HART_UNITS[currentUnitCode] || `U#${currentUnitCode}`;
    document.getElementById('maVal').textContent = `${ma.toFixed(3)} mA`;
    document.getElementById('pctVal').textContent = `${(((ma - 4) / 16) * 100).toFixed(2)} %`;
  }
  if (f.cmd === 15 && f.data.length >= 11) {
    currentUnitCode = f.data[2];
    const urv = window.HART.bytesToFloat(f.data[3], f.data[4], f.data[5], f.data[6]);
    const lrv = window.HART.bytesToFloat(f.data[7], f.data[8], f.data[9], f.data[10]);
    const u = window.HART_UNITS[currentUnitCode] || '';
    document.getElementById('lrvRead').textContent = `${lrv.toFixed(3)} ${u}`;
    document.getElementById('urvRead').textContent = `${urv.toFixed(3)} ${u}`;
    if (!document.getElementById('inLrv').value) document.getElementById('inLrv').value = lrv;
    if (!document.getElementById('inUrv').value) document.getElementById('inUrv').value = urv;
  }
}
document.addEventListener('deviceready', refreshBtDevices, false);
window.addEventListener('load', () => setTimeout(refreshBtDevices, 800));
