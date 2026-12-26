let _demoActive = false;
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
  const btn = document.querySelector('button[onclick="toggleDemoMode()"]');
  if (_demoActive) {
    ["inLrv","inUrv","inDamp","inTag","inLongTag"].forEach(id=>{const e=document.getElementById(id);if(e)e.value="";});
    _demoActive = false;
    if (btn) { btn.textContent = 'Demo'; btn.className = 'btn-outline'; }
    document.getElementById('devMfr').textContent = 'No Device';
    document.getElementById('devTag').textContent = 'TAG: --------';
    document.getElementById('pvVal').textContent = "---"; document.getElementById('pvUnit').textContent = '---';
    document.getElementById('maVal').textContent = "---"; document.getElementById('pctVal').textContent = "---";
    document.getElementById('lrvRead').textContent = "---"; document.getElementById('urvRead').textContent = "---";
    document.getElementById('svVal').textContent = '---'; document.getElementById('dampRead').textContent = "---";
    if (document.getElementById('uslRead')) document.getElementById('uslRead').textContent = '---';
    if (document.getElementById('minSpanRead')) document.getElementById('minSpanRead').textContent = '---';
    updateLoopBar(4);
    if (typeof clearTrendChart === 'function') clearTrendChart();
    showToast('Demo Mode Stopped', 'info');
    return;
  }
  _demoActive = true;
  if (btn) { btn.textContent = 'Exit'; btn.className = 'btn-warn'; }
  document.getElementById('devMfr').textContent = 'ENDRESS+HAUSER (DEMO)';
  document.getElementById('devTag').textContent = 'LONG TAG: PT-104A-REACTOR-PRESS';
  document.getElementById('pvVal').textContent = '2.450'; document.getElementById('pvUnit').textContent = 'bar';
  document.getElementById('maVal').textContent = '7.920 mA'; document.getElementById('pctVal').textContent = '24.50 %';
  document.getElementById('lrvRead').textContent = '0.000 bar'; document.getElementById('urvRead').textContent = '10.000 bar';
  document.getElementById('svVal').textContent = '31.4 °C'; document.getElementById('dampRead').textContent = '1.00 s';
  if (document.getElementById('uslRead')) document.getElementById('uslRead').textContent = '0.0..40.0 bar';
  if (document.getElementById('minSpanRead')) document.getElementById('minSpanRead').textContent = '0.40 bar';
  document.getElementById('inTag').value = 'PT-104A'; document.getElementById('inLongTag').value = 'PT-104A-REACTOR-PRESS';
  document.getElementById('inLrv').value = ""; document.getElementById('inUrv').value = 10; document.getElementById('inDamp').value = 1;
  updateLoopBar(7.92);
  if (typeof trendData !== 'undefined' && typeof pushTrendPoint === 'function') {
    trendData.length = 0;
    [2.38,2.40,2.42,2.45,2.49,2.52,2.48,2.44,2.41,2.43,2.46,2.50,2.47,2.45,2.44,2.46,2.45].forEach(v => pushTrendPoint(v, 4 + (v/10)*16));
  }
  showToast('Demo Mode Active (Tap Exit to exit)', 'ok');
}

setInterval(()=>{const b=document.getElementById("connBadge"),l=document.getElementById("btLamp");if(!b||!l)return;const on=b.classList.contains("connected");l.style.color=on?"#38bdf8":"#64748b";l.style.background=on?"rgba(14,165,233,.22)":"rgba(30,41,59,.6)";l.style.borderColor=on?"#38bdf8":"#334155";l.style.boxShadow=on?"0 0 12px rgba(56,189,248,.65)":"none";},400);

function upgradeSelect(sel){
  if(!sel||sel.dataset.cddDone)return;
  sel.dataset.cddDone="1";sel.classList.add("cdd-native");
  const wrap=document.createElement("div");wrap.className="cdd-wrap";
  const btn=document.createElement("button");btn.type="button";btn.className="cdd-btn";
  const lbl=document.createElement("span");lbl.style.cssText="overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
  btn.appendChild(lbl);const menu=document.createElement("div");menu.className="cdd-menu";
  function rebuild(){
    menu.innerHTML="";const cur=sel.options[sel.selectedIndex];lbl.textContent=cur?cur.textContent:"-- Select --";
    Array.from(sel.options).forEach((o,i)=>{
      const it=document.createElement("div");it.className="cdd-opt"+(i===sel.selectedIndex?" active":"");it.textContent=o.textContent;
      it.onclick=(e)=>{e.stopPropagation();sel.selectedIndex=i;sel.dispatchEvent(new Event("change",{bubbles:true}));rebuild();wrap.classList.remove("open");};
      menu.appendChild(it);
    });
  }
  btn.onclick=(e)=>{e.stopPropagation();document.querySelectorAll(".cdd-wrap.open").forEach(w=>{if(w!==wrap)w.classList.remove("open");});wrap.classList.toggle("open");};
  new MutationObserver(rebuild).observe(sel,{childList:true,subtree:true});sel.addEventListener("change",rebuild);rebuild();
  wrap.appendChild(btn);wrap.appendChild(menu);sel.parentNode.insertBefore(wrap,sel.nextSibling);
}
function initCustomDropdowns(){document.querySelectorAll("select").forEach(upgradeSelect);}
document.addEventListener("click",()=>document.querySelectorAll(".cdd-wrap.open").forEach(w=>w.classList.remove("open")));
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initCustomDropdowns);else initCustomDropdowns();

window.addEventListener("load",()=>{["inLrv","inUrv","inDamp","inTag","inLongTag","inPollAddr","inCustomMa","inMeasMa"].forEach(id=>{const e=document.getElementById(id);if(e)e.value="";});});

(function initTrexConfigMode() {
  const cfgIds = ["inTag", "inLongTag", "selUnit", "inLrv", "inUrv", "inDamp", "selTF", "inPollAddr"];
  const baseline = {};
  const dirty = new Set();
  function getVisualEl(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    if (el.tagName === "SELECT" && el.nextElementSibling && el.nextElementSibling.classList.contains("cdd-wrap")) {
      return el.nextElementSibling.querySelector(".cdd-btn") || el;
    }
    return el;
  }
  function updateTrexUI() {
    const btnSend = document.getElementById("btnSendTrex");
    const btnDisc = document.getElementById("btnDiscardTrex");
    const info = document.getElementById("trexPendingInfo");
    if (!btnSend || !info) return;
    cfgIds.forEach(id => {
      const vEl = getVisualEl(id);
      if (!vEl) return;
      if (dirty.has(id)) {
        vEl.style.borderColor = "#f59e0b";
        vEl.style.boxShadow = "0 0 0 1px rgba(245,158,11,0.55)";
        vEl.style.backgroundColor = "rgba(245,158,11,0.12)";
      } else {
        vEl.style.borderColor = "";
        vEl.style.boxShadow = "";
        vEl.style.backgroundColor = "";
      }
    });
    if (dirty.size > 0) {
      btnSend.style.background = "#f59e0b";
      btnSend.style.color = "#0f172a";
      btnSend.style.borderColor = "#fbbf24";
      btnSend.textContent = "SEND (" + dirty.size + ")";
      if (btnDisc) btnDisc.style.display = "inline-block";
      info.textContent = dirty.size + " parameter diubah (kuning) — siap dikirim";
      info.style.color = "#fbbf24";
    } else {
      btnSend.style.background = "";
      btnSend.style.color = "";
      btnSend.style.borderColor = "";
      btnSend.textContent = "SEND";
      if (btnDisc) btnDisc.style.display = "none";
      info.textContent = "Semua parameter sinkron dengan transmitter";
      info.style.color = "#94a3b8";
    }
  }
  window.syncTrexBaseline = function() {
    cfgIds.forEach(id => {
      const el = document.getElementById(id);
      if (el && !dirty.has(id)) baseline[id] = el.value;
    });
    updateTrexUI();
  };
  window.discardConfigChanges = function() {
    cfgIds.forEach(id => {
      const el = document.getElementById(id);
      if (el && dirty.has(id) && baseline[id] !== undefined) {
        el.value = baseline[id];
        if (el.tagName === "SELECT") el.dispatchEvent(new Event("change"));
      }
    });
    dirty.clear();
    updateTrexUI();
  };
  // isi nilai dari backup dan tandai sebagai perubahan
  window.setTrexValue = function(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === "selUnit" && typeof ensureUnitOption === "function") ensureUnitOption(value);
    el.value = String(value);
    if (el.tagName === "SELECT") el.dispatchEvent(new Event("change"));
    if (el.value !== baseline[id]) dirty.add(id); else dirty.delete(id);
    updateTrexUI();
  };
  function showValue(id, value) {
    const el = document.getElementById(id);
    if (el && el.tagName === "SELECT") {
      const o = Array.from(el.options).find(x => x.value === value);
      return o ? o.textContent : value;
    }
    return value || "(kosong)";
  }
  window.sendConfigBatch = function() {
    if (dirty.size === 0) return;
    const names = { inTag: "Tag", inLongTag: "Long Tag", selUnit: "Unit", inLrv: "LRV", inUrv: "URV", inDamp: "Damping", selTF: "Transfer Function", inPollAddr: "Polling Address" };
    const changes = Array.from(dirty).map(id => names[id] + ": " + showValue(id, baseline[id]) + " -> " + showValue(id, document.getElementById(id).value));
    if (!confirm("KIRIM PERUBAHAN KE TRANSMITTER?\n\n" + changes.join("\n") + "\n\nPastikan controller mode MANUAL.")) return;
    if (typeof saveBackup === "function") saveBackup(true);
    const queue = [];
    if (dirty.has("selUnit") && typeof writeUnit === "function") queue.push(writeUnit);
    if ((dirty.has("inLrv") || dirty.has("inUrv")) && typeof writeRange === "function") queue.push(writeRange);
    if (dirty.has("inDamp") && typeof writeDamping === "function") queue.push(writeDamping);
    if (dirty.has("selTF") && typeof writeTransferFunc === "function") queue.push(writeTransferFunc);
    if (dirty.has("inTag") && typeof writeTag === "function") queue.push(writeTag);
    if (dirty.has("inLongTag") && typeof writeHart7LongTag === "function") queue.push(writeHart7LongTag);
    if (dirty.has("inPollAddr") && typeof writePollingAddress === "function") queue.push(writePollingAddress);
    dirty.clear();
    cfgIds.forEach(id => { const el = document.getElementById(id); if (el) baseline[id] = el.value; });
    updateTrexUI();
    queue.forEach(fn => fn()); // antrean TX di app.js yang mengurutkan
  };
  function bindEvents() {
    cfgIds.forEach(id => {
      const el = document.getElementById(id);
      if (!el || el.dataset.trexBound) return;
      el.dataset.trexBound = "1";
      baseline[id] = el.value;
      const handler = (e) => {
        if (!e.isTrusted) return;
        if (el.value !== baseline[id]) dirty.add(id);
        else dirty.delete(id);
        updateTrexUI();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindEvents);
  else bindEvents();
  setTimeout(bindEvents, 800);
})();
(function initGlobalHaptic() {
  document.addEventListener("click", function(e) {
    const btn = e.target.closest("button");
    if (!btn || !navigator.vibrate) return;
    const txt = (btn.textContent || "").trim().toLowerCase();
    const fn = (btn.getAttribute("onclick") || "").toLowerCase();
    if (txt.includes("disconnect") || txt.includes("discard")) {
      navigator.vibrate(30);
    } else if (
      txt.includes("connect") ||
      txt.includes("scan") ||
      txt.startsWith("send") ||
      fn.includes("connect") ||
      fn.includes("scan") ||
      fn.includes("sendconfigbatch")
    ) {
      navigator.vibrate([35, 45, 50]);
    } else if (btn.classList.contains("btn-primary") || btn.classList.contains("btn-green") || btn.classList.contains("btn-warn") || btn.classList.contains("btn-danger")) {
      navigator.vibrate(20);
    }
  }, true);
})();
