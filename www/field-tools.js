// Status device (no.1), backup konfigurasi (no.3), info device (no.4), pesan error (no.5)
window.deviceConfig = {};

const HART_STATUS_BITS = [
  [0x80, 'Device malfunction', '#ef4444'],
  [0x40, 'Konfigurasi pernah diubah', '#94a3b8'],
  [0x20, 'Cold start (device baru menyala / restart)', '#94a3b8'],
  [0x10, 'Ada status tambahan (tekan Read Status)', '#f59e0b'],
  [0x08, 'Loop current fixed', '#f59e0b'],
  [0x04, 'Loop current saturated (arus mentok)', '#ef4444'],
  [0x02, 'Variabel selain PV di luar batas', '#f59e0b'],
  [0x01, 'PV di luar batas sensor', '#ef4444']
];

function hartErrorText(cmd, code) {
  const general = {
    2: 'Pilihan tidak valid', 3: 'Nilai terlalu besar', 4: 'Nilai terlalu kecil', 5: 'Data kurang',
    6: 'Error khusus device', 7: 'Device dalam mode Write Protect', 16: 'Akses dibatasi',
    32: 'Device sibuk', 64: 'Perintah tidak didukung transmitter ini'
  };
  const range = { 9: 'LRV terlalu tinggi', 10: 'LRV terlalu rendah', 11: 'URV terlalu tinggi', 12: 'URV terlalu rendah', 13: 'LRV dan URV di luar batas', 14: 'Peringatan: span terlalu kecil', 18: 'Unit tidak diterima', 29: 'Span tidak valid' };
  const applied = { 9: 'Input proses terlalu tinggi', 10: 'Input proses terlalu rendah', 14: 'Peringatan: span terlalu kecil', 29: 'Span tidak valid' };
  const special = { 34: { 8: 'Peringatan: nilai dibulatkan ke yang terdekat' }, 35: range, 36: applied, 37: applied, 40: { 11: 'Loop current tidak aktif (mode multidrop)' }, 43: applied, 44: { 2: 'Unit tidak diterima' } };
  return (special[cmd] && special[cmd][code]) || general[code] || `Ditolak (response code ${code})`;
}

(function () {
  const $ = id => document.getElementById(id);
  const BACKUP_KEY = 'hartBackups';
  let extStatus = '';

  function buildCards() {
    const tab = $('tab-diag');
    if (!tab || $('cardStatus')) return;
    const card = (id, title, body) => `<div class="card" id="${id}"><div class="ctitle"><span>${title}</span></div>${body}</div>`;
    tab.insertAdjacentHTML('afterbegin',
      card('cardStatus', 'Status Device', '<div id="statusList" style="font-size:12px;line-height:1.8">Belum ada data</div>') +
      card('cardInfo', 'Info Device', '<div id="infoList" style="font-size:12px;line-height:1.8">Belum ada data</div>') +
      card('cardBackup', 'Backup Konfigurasi', '<div class="row" style="margin-bottom:8px"><select id="selBackup"></select></div><div class="row"><button class="btn-primary" style="flex:1" onclick="saveBackup()">Simpan Backup</button><button class="btn-warn" style="flex:1" onclick="loadBackup()">Muat ke CONFIG</button></div>'));
    refreshBackupList();
  }
  function renderLines(boxId, lines) {
    const box = $(boxId);
    if (!box) return;
    box.textContent = '';
    lines.forEach(([text, color]) => {
      const d = document.createElement('div');
      d.textContent = text;
      if (color) d.style.color = color;
      box.appendChild(d);
    });
  }
  function renderStatus(status) {
    const lines = HART_STATUS_BITS.filter(([bit]) => status & bit).map(([, t, c]) => [t, c]);
    if (!lines.length) lines.push(['Normal, tidak ada status aktif', '#34d399']);
    if (extStatus) lines.push([extStatus, '#94a3b8']);
    renderLines('statusList', lines);
  }
  function renderInfo() {
    const c = window.deviceConfig;
    const rows = [['Manufacturer', c.mfr], ['Kode tipe', c.devType], ['HART revision', c.hartRev], ['Device revision', c.devRev],
      ['Software revision', c.swRev], ['Serial (Device ID)', c.deviceId], ['Final assembly', c.assembly],
      ['Descriptor', c.descriptor], ['Tanggal di device', c.date && `${c.date[0]}/${c.date[1]}/${1900 + c.date[2]}`]];
    renderLines('infoList', rows.map(([k, v]) => [`${k}: ${v === undefined || v === '' ? '---' : v}`]));
  }

  function parse(f) {
    if (f.respCode & 0x80) return; // error komunikasi
    renderStatus(f.devStatus);
    const d = f.data, c = window.deviceConfig;
    const num = (i, n) => d.slice(i, i + n).reduce((a, b) => a * 256 + b, 0);
    if (f.cmd === 0 && d.length >= 12) {
      const id = num(9, 3);
      if (c.deviceId !== id) { window.deviceConfig = {}; extStatus = ''; }
      const n = window.deviceConfig, hart7 = d[4] >= 7 && d.length >= 19;
      const mfrId = hart7 ? num(17, 2) : d[1];
      n.mfr = window.HART_MFR[mfrId] || `Mfr #${mfrId}`;
      n.devType = '0x' + (hart7 ? num(1, 2) : d[2]).toString(16).toUpperCase();
      n.hartRev = d[4]; n.devRev = d[5]; n.swRev = d[6]; n.deviceId = id;
      if ($('devMfr')) $('devMfr').textContent = n.mfr;
      renderInfo();
      sendHartFrame(window.HART.buildLongFrame(16), 'Cmd 16 Final Assembly');
      sendHartFrame(window.HART.buildLongFrame(48), 'Cmd 48 Status');
    }
    if (f.cmd === 13 && d.length >= 21) {
      c.tag = window.HART.decodePackedAscii(d.slice(0, 6));
      c.descriptor = window.HART.decodePackedAscii(d.slice(6, 18));
      c.date = d.slice(18, 21);
      renderInfo();
    }
    if (f.cmd === 15 && d.length >= 15) {
      const flt = i => window.HART.bytesToFloat(d[i], d[i + 1], d[i + 2], d[i + 3]);
      c.tf = d[1]; c.unit = d[2]; c.urv = flt(3); c.lrv = flt(7); c.damp = flt(11);
    }
    if (f.cmd === 16 && d.length >= 3) { c.assembly = num(0, 3); renderInfo(); }
    if (f.cmd === 20 && d.length >= 32) c.longTag = String.fromCharCode(...d.slice(0, 32)).replace(/\0/g, '').trim();
    if (f.cmd === 48 && d.length) {
      extStatus = 'Status khusus pabrikan (hex): ' + toHex(d.slice(0, 6));
      if (d.length > 6 && (d[6] & 0x01)) extStatus += ' | Perlu maintenance';
      if (d.length > 6 && (d[6] & 0x02)) extStatus += ' | Ada alert variabel';
      renderStatus(f.devStatus);
    }
  }
  const prev = window.handleHartFrame;
  window.handleHartFrame = function (f) { prev(f); parse(f); };

  // ----- Backup -----
  function readBackups() {
    try { return JSON.parse(localStorage.getItem(BACKUP_KEY)) || []; } catch (e) { return []; }
  }
  function refreshBackupList() {
    const sel = $('selBackup');
    if (!sel) return;
    sel.innerHTML = '';
    const list = readBackups();
    if (!list.length) list.push(null);
    list.forEach((b, i) => {
      const o = document.createElement('option');
      o.value = b ? i : '';
      o.textContent = b ? `${b.tag || 'Tanpa tag'} - ${b.time}` : 'Belum ada backup';
      sel.appendChild(o);
    });
  }
  window.saveBackup = function (auto) {
    const c = window.deviceConfig;
    if (c.lrv === undefined) { if (!auto) notify('Data belum terbaca. Tekan Refresh dulu', 'warn'); return false; }
    const list = readBackups();
    list.unshift({ ...c, time: new Date().toLocaleString('id-ID') + (auto ? ' (otomatis)' : '') });
    try { localStorage.setItem(BACKUP_KEY, JSON.stringify(list.slice(0, 20))); }
    catch (e) { notify('Backup gagal disimpan', 'err'); return false; }
    refreshBackupList();
    if (!auto) notify('Backup tersimpan', 'ok');
    return true;
  };
  window.loadBackup = function () {
    const b = readBackups()[$('selBackup').value];
    if (!b || $('selBackup').value === '') { notify('Pilih backup dulu', 'warn'); return; }
    if (window.deviceConfig.deviceId === undefined) { notify('Connect dan Refresh dulu', 'warn'); return; }
    if (b.deviceId !== window.deviceConfig.deviceId && !confirm('Backup ini dari transmitter LAIN. Tetap muat?')) return;
    const map = { inTag: b.tag, inLongTag: b.longTag, selUnit: b.unit, inLrv: b.lrv, inUrv: b.urv, inDamp: b.damp, selTF: b.tf };
    Object.entries(map).forEach(([id, v]) => { if (v !== undefined && v !== '') window.setTrexValue(id, v); });
    notify('Backup dimuat ke CONFIG. Periksa lalu tekan SEND', 'ok');
  };

  buildCards();
})();
