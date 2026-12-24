function showToast(msg, type = 'info') {
  let t = document.getElementById('toastBox');
  if (!t) { t = document.createElement('div'); t.id = 'toastBox'; document.body.appendChild(t); }
  const c = { ok: '#10b981', warn: '#f59e0b', err: '#ef4444', info: '#00d2ff' }[type] || '#00d2ff';
  t.style.cssText = `position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:9999;background:#0f172a;color:#fff;border:1px solid ${c};border-left:4px solid ${c};padding:9px 14px;border-radius:10px;font-size:12px;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.6);max-width:90%;text-align:center;opacity:1;`;
  t.textContent = msg;
  clearTimeout(window._tTmr); window._tTmr = setTimeout(() => { t.style.opacity = '0'; }, 2600);
}
function updateLoopBar(ma) {
  const b = document.getElementById('maBarFill');
  if (b) b.style.width = Math.max(0, Math.min(100, ((ma - 4) / 16) * 100)) + '%';
}
function toggleDemoMode() {
  document.getElementById('devMfr').textContent = 'ENDRESS+HAUSER (DEMO)';
  document.getElementById('devTag').textContent = 'LONG TAG: PT-104A-REACTOR-PRESS';
  document.getElementById('pvVal').textContent = '2.450';
  document.getElementById('pvUnit').textContent = 'bar';
  document.getElementById('maVal').textContent = '7.920 mA';
  document.getElementById('pctVal').textContent = '24.50 %';
  document.getElementById('lrvRead').textContent = '0.000 bar';
  document.getElementById('urvRead').textContent = '10.000 bar';
  document.getElementById('svVal').textContent = '31.4 °C';
  document.getElementById('dampRead').textContent = '1.00 s';
  document.getElementById('uslRead').textContent = '0.0..40.0 bar';
  document.getElementById('minSpanRead').textContent = '0.40 bar';
  document.getElementById('inTag').value = 'PT-104A';
  document.getElementById('inLongTag').value = 'PT-104A-REACTOR-PRESS';
  document.getElementById('inLrv').value = 0; document.getElementById('inUrv').value = 10; document.getElementById('inDamp').value = 1;
  updateLoopBar(7.92);
  if (typeof trendData !== 'undefined' && typeof pushTrendPoint === 'function') {
    trendData.length = 0;
    [2.38,2.40,2.42,2.45,2.49,2.52,2.48,2.44,2.41,2.43,2.46,2.50,2.47,2.45,2.44,2.46,2.45].forEach(v => pushTrendPoint(v, 4 + (v/10)*16));
  }
  showToast('Demo Mode Active: E+H Pressure Transmitter', 'ok');
}
