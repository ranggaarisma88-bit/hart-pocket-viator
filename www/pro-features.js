let TREND_MAX = 80, trendFrozen = false, hoverIdx = -1;
const trendData = []; // { pv, ma, ts }

function pushTrendPoint(pv, ma) {
  if (trendFrozen) return;
  const now = new Date().toTimeString().split(' ')[0];
  trendData.push({ pv, ma, ts: now });
  if (trendData.length > TREND_MAX) trendData.shift();
  drawTrendChart();
}

function toggleFreezeTrend() {
  trendFrozen = !trendFrozen;
  const btn = document.getElementById('btnFreezeTrend');
  if (btn) {
    btn.textContent = trendFrozen ? 'FROZEN' : 'FREEZE';
    btn.style.background = trendFrozen ? '#f59e0b' : 'transparent';
    btn.style.color = trendFrozen ? '#1a1000' : '#e2e8f0';
  }
  showToast(trendFrozen ? 'Chart Frozen for Inspection' : 'Chart Live Resumed', trendFrozen ? 'warn' : 'ok');
}

function clearTrendChart() {
  trendData.length = 0;
  hoverIdx = -1;
  drawTrendChart();
}

function drawTrendChart() {
  const cvs = document.getElementById('trendCanvas');
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  const dpr = window.devicePixelRatio || 2;
  const w = cvs.width = cvs.clientWidth * dpr;
  const h = cvs.height = 175 * dpr;
  ctx.clearRect(0, 0, w, h);

  const padL = 54 * dpr, padR = 12 * dpr, padT = 16 * dpr, padB = 22 * dpr;
  const plotW = w - padL - padR, plotH = h - padT - padB;

  // Grid & Axis lines
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padT + (plotH / 4) * i;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
  }
  for (let j = 0; j <= 5; j++) {
    const x = padL + (plotW / 5) * j;
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
  }

  if (trendData.length < 2) {
    ctx.fillStyle = '#64748b';
    ctx.font = `${11 * dpr}px sans-serif`;
    ctx.fillText('Waiting for live samples (Tap Live: ON or Demo)...', padL + 10, padT + plotH / 2);
    return;
  }

  const pvs = trendData.map(d => d.pv);
  const rawMin = Math.min(...pvs), rawMax = Math.max(...pvs);
  const margin = ((rawMax - rawMin) * 0.12) || 0.05;
  const minV = rawMin - margin, maxV = rawMax + margin, span = maxV - minV;

  const statsEl = document.getElementById('trendStats');
  if (statsEl) statsEl.textContent = `Min:${rawMin.toFixed(2)}  Max:${rawMax.toFixed(2)}  Δ:${(rawMax - rawMin).toFixed(3)}`;

  // Y-Axis Labels (PV)
  ctx.fillStyle = '#94a3b8';
  ctx.font = `bold ${9.5 * dpr}px monospace`;
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const val = maxV - (span / 4) * i;
    const y = padT + (plotH / 4) * i + (3 * dpr);
    ctx.fillText(val.toFixed(2), padL - (6 * dpr), y);
  }

  // Secondary Trace: Loop mA (4-20 mA dashed emerald)
  ctx.save();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
  ctx.setLineDash([5 * dpr, 4 * dpr]);
  ctx.lineWidth = 1.6 * dpr;
  ctx.beginPath();
  trendData.forEach((d, idx) => {
    const x = padL + (idx / (trendData.length - 1)) * plotW;
    const normMa = Math.max(0, Math.min(1, (d.ma - 4) / 16));
    const y = padT + plotH - normMa * plotH;
    if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();

  // Primary Trace Area Gradient (PV Cyan)
  const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
  grad.addColorStop(0, 'rgba(0, 210, 255, 0.32)');
  grad.addColorStop(1, 'rgba(0, 210, 255, 0.0)');
  ctx.beginPath();
  trendData.forEach((d, idx) => {
    const x = padL + (idx / (trendData.length - 1)) * plotW;
    const y = padT + plotH - ((d.pv - minV) / span) * plotH;
    if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.lineTo(padL + plotW, padT + plotH);
  ctx.lineTo(padL, padT + plotH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Primary Trace Glowing Line (PV Cyan)
  ctx.save();
  ctx.strokeStyle = '#00d2ff';
  ctx.shadowColor = '#00d2ff';
  ctx.shadowBlur = 8 * dpr;
  ctx.lineWidth = 2.4 * dpr;
  ctx.beginPath();
  trendData.forEach((d, idx) => {
    const x = padL + (idx / (trendData.length - 1)) * plotW;
    const y = padT + plotH - ((d.pv - minV) / span) * plotH;
    if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();

  // Latest dot pulse
  const last = trendData[trendData.length - 1];
  const lx = padL + plotW;
  const ly = padT + plotH - ((last.pv - minV) / span) * plotH;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(lx, ly, 3.5 * dpr, 0, Math.PI * 2); ctx.fill();

  // Touch Crosshair Inspection
  if (hoverIdx >= 0 && hoverIdx < trendData.length) {
    const pt = trendData[hoverIdx];
    const hx = padL + (hoverIdx / (trendData.length - 1)) * plotW;
    const hy = padT + plotH - ((pt.pv - minV) / span) * plotH;
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + plotH); ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(hx, hy, 4.5 * dpr, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(padL + 6 * dpr, padT + 4 * dpr, 195 * dpr, 20 * dpr);
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'left';
    ctx.font = `bold ${9.5 * dpr}px monospace`;
    ctx.fillText(`${pt.ts} | PV:${pt.pv.toFixed(3)} | ${pt.ma.toFixed(2)}mA`, padL + 10 * dpr, padT + 17 * dpr);
  }
}

function bindChartTouch() {
  const cvs = document.getElementById('trendCanvas');
  if (!cvs || cvs.dataset.bound) return;
  cvs.dataset.bound = '1';
  const handleTouch = (clientX) => {
    if (trendData.length < 2) return;
    const rect = cvs.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (clientX - rect.left - 27) / (rect.width - 33)));
    hoverIdx = Math.round(relX * (trendData.length - 1));
    drawTrendChart();
  };
  cvs.addEventListener('touchstart', e => handleTouch(e.touches[0].clientX), { passive: true });
  cvs.addEventListener('touchmove', e => handleTouch(e.touches[0].clientX), { passive: true });
  cvs.addEventListener('mousedown', e => handleTouch(e.clientX));
}

function readHart7LongTag() { sendHartFrame(window.HART.buildLongFrame(20), 'Cmd 20 Read HART 7 Long Tag'); }
function writeHart7LongTag() {
  const lt = document.getElementById('inLongTag').value.trim();
  if (!lt) { showToast('Enter HART 7 Long Tag (up to 32 chars)', 'warn'); return; }
  const bytes = Array.from(lt.padEnd(32, '\0').slice(0, 32)).map(c => c.charCodeAt(0) & 0xFF);
  sendHartFrame(window.HART.buildLongFrame(22, bytes), 'Cmd 22 Write Long Tag');
  setTimeout(readHart7LongTag, 600);
}

window.addEventListener('DOMContentLoaded', () => {
  bindChartTouch();
  const prevHandle = window.handleHartFrame;
  if (prevHandle) {
    window.handleHartFrame = function(f) {
      prevHandle(f);
      if (f.cmd === 0 && f.respCode === 0) setTimeout(readHart7LongTag, 1400);
      if (f.cmd === 3 && f.data.length >= 9 && f.respCode === 0) {
        const ma = window.HART.bytesToFloat(f.data[0], f.data[1], f.data[2], f.data[3]);
        const pv = window.HART.bytesToFloat(f.data[5], f.data[6], f.data[7], f.data[8]);
        pushTrendPoint(pv, ma);
      }
      if (f.cmd === 20 && f.data.length >= 32 && f.respCode === 0) {
        const longTag = String.fromCharCode(...f.data.slice(0, 32)).replace(/\0/g, '').trim();
        if (longTag) {
          document.getElementById('devTag').textContent = 'LONG TAG: ' + longTag;
          const inp = document.getElementById('inLongTag');
          if (inp && !inp.value) inp.value = longTag;
        }
      }
      if (f.cmd === 22 && f.respCode === 0) showToast('HART 7 Long Tag Updated!', 'ok');
    };
  }
  const prevDemo = window.toggleDemoMode;
  if (prevDemo) {
    window.toggleDemoMode = function() {
      prevDemo();
      document.getElementById('devTag').textContent = 'LONG TAG: PT-104A-REACTOR-PRESS';
      document.getElementById('inLongTag').value = 'PT-104A-REACTOR-PRESS';
      trendData.length = 0;
      const sample = [2.38,2.40,2.42,2.45,2.49,2.52,2.48,2.44,2.41,2.43,2.46,2.50,2.47,2.45,2.44,2.46,2.45];
      sample.forEach(v => pushTrendPoint(v, 4 + (v / 10) * 16));
    };
  }
});

function readSensorLimits() {
  sendHartFrame(window.HART.buildLongFrame(14), 'Cmd 14 Sensor Limits');
}

function scanMultiDrop() {
  if (!isConnected) { showToast('Connect Viator first', 'warn'); return; }
  window._foundDevice = false; showToast('Scanning Digital Loop Addresses 0..15...', 'info');
  let addr = 0;
  const tmr = setInterval(() => {
    if (addr > 15 || window._foundDevice) { clearInterval(tmr); return; }
    const f = new Uint8Array([0xFF,0xFF,0xFF,0xFF,0xFF, 0x02, addr & 0x0F, 0x00, 0x00, 0x02 ^ (addr & 0x0F)]);
    sendHartFrame(f, 'Scan Addr ' + addr);
    addr++;
  }, 350);
}

(function(){const orig=window.handleHartFrame;window.handleHartFrame=function(f){if(orig)orig(f);if(f.cmd===0&&f.respCode===0){window._foundDevice=true;setTimeout(readSensorLimits,1750);}if(f.cmd===14&&f.data.length>=16&&f.respCode===0){const u=window.HART_UNITS[f.data[3]]||"";const usl=window.HART.bytesToFloat(f.data[4],f.data[5],f.data[6],f.data[7]);const lsl=window.HART.bytesToFloat(f.data[8],f.data[9],f.data[10],f.data[11]);const ms=window.HART.bytesToFloat(f.data[12],f.data[13],f.data[14],f.data[15]);const el1=document.getElementById("uslRead"),el2=document.getElementById("minSpanRead");if(el1)el1.textContent=lsl.toFixed(1)+".."+usl.toFixed(1)+" "+u;if(el2)el2.textContent=ms.toFixed(2)+" "+u;}};})();

function writePollingAddress() {
  const addr = parseInt(document.getElementById('inPollAddr').value, 10);
  if (isNaN(addr) || addr < 0 || addr > 63) { showToast('Enter Address 0 (Analog) or 1..63 (Digital Loop)', 'warn'); return; }
  const msg = addr === 0 ? 'Set Address 0: NORMAL 4-20mA ANALOG MODE?' : `Set Address ${addr}: DIGITAL LOOP MODE (Current fixed at 4mA)?`;
  if (!confirm(msg)) return;
  sendHartFrame(window.HART.buildLongFrame(6, [addr]), 'Cmd 6 PollingAddr=' + addr);
  setTimeout(scanHartDevice, 650);
}

(function(){const o=window.handleHartFrame;window.handleHartFrame=function(f){if(o)o(f);if(f.cmd===6&&f.data.length>=1&&f.respCode===0){const a=f.data[0];const el=document.getElementById("loopModeRead");if(el)el.textContent=a===0?"ANALOG (0)":"DIGITAL ("+a+")";showToast(a===0?"Mode: Analog 4-20mA (Addr 0)":"Loop Digital Active (Addr "+a+")","ok");}};})();

function trimDacCurrent(pointMa) {
  const meas = parseFloat(document.getElementById('inMeasMa').value);
  if (isNaN(meas) || meas < 3.5 || meas > 20.5) { showToast('Enter measured multimeter mA (3.50 - 20.50)', 'warn'); return; }
  const cmd = pointMa === 4 ? 45 : 46;
  if (!confirm(`Confirm D/A Trim ${pointMa} mA using multimeter reading ${meas.toFixed(3)} mA?`)) return;
  sendHartFrame(window.HART.buildLongFrame(cmd, window.HART.floatToBytes(meas)), `Cmd ${cmd} D/A Trim (${pointMa}mA=${meas})`);
  showToast(`D/A ${pointMa}mA Trim sent (${meas.toFixed(3)} mA)`, 'ok');
}

function sendCustomHex(){const raw=document.getElementById("inRawHex").value.trim().split(/\s+/).map(x=>parseInt(x,16)).filter(n=>!isNaN(n));if(!raw.length)return;sendHartFrame(window.HART.buildLongFrame(raw[0],raw.slice(1)),"Custom Cmd "+raw[0]);}(function(){const o=window.handleHartFrame;window.handleHartFrame=function(f){if(o)o(f);if(f.cmd===3&&f.data.length>=24&&f.respCode===0){const u3=window.HART_UNITS[f.data[14]]||"",tv=window.HART.bytesToFloat(f.data[15],f.data[16],f.data[17],f.data[18]);const u4=window.HART_UNITS[f.data[19]]||"",qv=window.HART.bytesToFloat(f.data[20],f.data[21],f.data[22],f.data[23]);const e3=document.getElementById("tvVal"),e4=document.getElementById("qvVal");if(e3)e3.textContent=tv.toFixed(2)+" "+u3;if(e4)e4.textContent=qv.toFixed(2)+" "+u4;}};})();
