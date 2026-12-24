const TREND_MAX = 60;
const trendPv = [], trendMa = [];

function pushTrendPoint(pv, ma) {
  trendPv.push(pv);
  trendMa.push(ma);
  if (trendPv.length > TREND_MAX) trendPv.shift();
  if (trendMa.length > TREND_MAX) trendMa.shift();
  drawTrendChart();
}

function drawTrendChart() {
  const cvs = document.getElementById('trendCanvas');
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  const w = cvs.width = cvs.clientWidth * 2;
  const h = cvs.height = 220;
  ctx.clearRect(0, 0, w, h);

  // Grid lines
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const y = (h / 4) * i;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
  if (trendPv.length < 2) return;

  const minV = Math.min(...trendPv), maxV = Math.max(...trendPv);
  const span = (maxV - minV) || 1;
  const statsEl = document.getElementById('trendStats');
  if (statsEl) statsEl.textContent = `Min: ${minV.toFixed(3)} | Max: ${maxV.toFixed(3)} | Δ: ${(maxV - minV).toFixed(3)}`;

  ctx.strokeStyle = '#00d2ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  trendPv.forEach((v, idx) => {
    const x = (idx / (TREND_MAX - 1)) * w;
    const y = h - 18 - ((v - minV) / span) * (h - 36);
    if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function readHart7LongTag() {
  sendHartFrame(window.HART.buildLongFrame(20), 'Cmd 20 Read HART 7 Long Tag');
}

function writeHart7LongTag() {
  const lt = document.getElementById('inLongTag').value.trim();
  if (!lt) { showToast('Enter HART 7 Long Tag (up to 32 chars)', 'warn'); return; }
  const bytes = Array.from(lt.padEnd(32, '\0').slice(0, 32)).map(c => c.charCodeAt(0) & 0xFF);
  sendHartFrame(window.HART.buildLongFrame(22, bytes), 'Cmd 22 Write Long Tag');
  setTimeout(readHart7LongTag, 600);
}

window.addEventListener("DOMContentLoaded", () => {
  const prevHandle = window.handleHartFrame;
  if (prevHandle) {
    window.handleHartFrame = function(f) {
      prevHandle(f);
      if (f.cmd === 0 && f.respCode === 0) {
        setTimeout(readHart7LongTag, 1400);
      }
      if (f.cmd === 3 && f.data.length >= 9 && f.respCode === 0) {
        const ma = window.HART.bytesToFloat(f.data[0], f.data[1], f.data[2], f.data[3]);
        const pv = window.HART.bytesToFloat(f.data[5], f.data[6], f.data[7], f.data[8]);
        pushTrendPoint(pv, ma);
      }
      if (f.cmd === 20 && f.data.length >= 32 && f.respCode === 0) {
        const longTag = String.fromCharCode(...f.data.slice(0, 32)).replace(/\0/g, "").trim();
        if (longTag) {
          document.getElementById("devTag").textContent = "LONG TAG: " + longTag;
          const inp = document.getElementById("inLongTag");
          if (inp && !inp.value) inp.value = longTag;
        }
      }
      if (f.cmd === 22 && f.respCode === 0) showToast("HART 7 Long Tag Updated!", "ok");
    };
  }
  const prevDemo = window.toggleDemoMode;
  if (prevDemo) {
    window.toggleDemoMode = function() {
      prevDemo();
      document.getElementById("devTag").textContent = "LONG TAG: PT-104A-REACTOR-PRESS";
      document.getElementById("inLongTag").value = "PT-104A-REACTOR-PRESS";
      trendPv.length = 0;
      [2.41, 2.43, 2.45, 2.48, 2.46, 2.44, 2.45, 2.47, 2.45].forEach(v => pushTrendPoint(v, 4 + (v/10)*16));
    };
  }
});
