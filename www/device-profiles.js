const HART_PROFILES = {
  17: {
    vendor: "Endress+Hauser", color: "#38bdf8",
    temp: { models: "iTEMP TMT82 / TMT72", cat: "Temperature (HART 7)", note: "Cek LSL/USL sensor RTD Pt100 (2/3/4-wire) atau TC sebelum ubah LRV/URV.", rows: [["Sensor", "Pt100 (2/3/4-Wire) / TC K,J,N,T"], ["Diagnostik", "NE107 Sensor Break & Corrosion"]] },
    level: { models: "Levelflex FMP51 / FMP54 / FMP55", cat: "Guided-Wave Radar Level / Interface", note: "FMP55: PV=Total Level, SV=Interface, TV/QV=Echo Amp. Min Span NaN adalah normal.", rows: [["Calib", "Empty (E)=4mA | Full (F)=20mA"], ["FMP55", "PV: Level | SV: Interface | TV/QV: Echo"]] },
    flow: { models: "Promass / Promag / Prowirl", cat: "Coriolis / MagFlow / Vortex", note: "Pastikan pipa penuh dan aliran nol sebelum Zero Adjustment.", rows: [["Multi-Var", "PV: Flow | SV: Totalizer | TV: Temp/Dens"]] },
    press: { models: "Cerabar / Deltabar PMP / PMD", cat: "Pressure & DP Transmitter", note: "Gunakan Cmd 43 (Zero Trim) saat equalizing/venting terbuka.", rows: [["DP Flow", "Set Transfer Func ke Square Root"]] }
  },
  38: {
    vendor: "Emerson / Rosemount", color: "#60a5fa",
    press: { models: "Rosemount 3051S / 3051C / 2051", cat: "Coplanar Pressure & DP Flow", note: "Lakukan Cmd 43 Zero Trim hanya saat DP nol mutlak.", rows: [["DP Flow", "Square Root + Low-Flow Cutoff"], ["Diagnostik", "Power Advisory & Plugged Line"]] },
    temp: { models: "Rosemount 3144P / 644", cat: "Smart Temperature Transmitter", note: "Cek SV/TV untuk memantau suhu terminal dan Sensor 2 (Hot Backup).", rows: [["Sensor", "RTD Pt100 2/3/4-Wire, TC, mV, Ohm"]] },
    level: { models: "Rosemount 5408 / 5300 / 3308", cat: "Radar & Guided Wave Radar", note: "Verifikasi tinggi tangki (URP ke LRP) sebelum ubah range.", rows: [["Multi-Var", "PV: Level | SV: Distance | TV: Signal"]] }
  },
  55: {
    vendor: "Yokogawa", color: "#f59e0b",
    press: { models: "EJX110A / EJX530A / EJA110E", cat: "DPharp Pressure & DP Flow", note: "Untuk Flow DP (Orifice/Pitot), set Transfer Function ke Square Root.", rows: [["Low-Flow", "Cutoff 0.5% - 2.0% (Linear/Zero)"], ["Zero Trim", "Cmd 43 saat Equalizing Valve Open"]] },
    temp: { models: "YTA610 / YTA710", cat: "Smart Temperature Transmitter", note: "Mendukung dual-sensor failover dan Callendar-Van Dusen.", rows: [["Input", "RTD Pt100, Thermocouple, mV, Ohm"]] },
    flow: { models: "ADMAG AXF / DY / ROTAMASS", cat: "MagFlow / Vortex / Coriolis", note: "Disarankan Damping 1.0 - 3.0 detik untuk aliran berdenyut.", rows: [["Output", "4-20 mA Proportional Flow"]] }
  }
};

(function() {
  // Kategori ditentukan dari unit PV; unit yang tidak dikenal tidak ditebak
  function getCat(u) {
    u = (u || "").replace("🔒", "").trim().toLowerCase();
    if (/^(°c|°f|°r|k|ohm|kohm|mv)$/.test(u)) return "temp";
    if (/^(inh2o(\(.*\))?|mmh2o(\(.*\))?|inhg|mmhg|fth2o|psi|bar|mbar|g\/cm²|kg\/cm²|pa|kpa|mpa|torr|atm)$/.test(u)) return "press";
    if (/\/(s|min|h|d)$/.test(u) || /^(gpm|lpm|scfm)$/.test(u)) return "flow";
    if (/^(%|m|mm|cm|ft|in|ft-in-16)$/.test(u)) return "level";
    return null;
  }

  function getMfrId() {
    const name = window.deviceConfig && window.deviceConfig.mfr;
    const id = name && Object.keys(window.HART_MFR).find(k => window.HART_MFR[k] === name);
    return id ? Number(id) : window.HART.longAddr[0] & 0x3F;
  }

  let lastKey = "";
  function updateProfileCard() {
    let card = document.getElementById("devProfileCard");
    const conn = typeof isConnected !== "undefined" && isConnected;
    const brand = conn && window.HART && window.HART.longAddr ? HART_PROFILES[getMfrId()] : null;
    const cat = brand ? getCat(document.getElementById("pvUnit")?.textContent) : null;
    const spec = cat ? brand[cat] : null; // tidak ada profil = kartu disembunyikan
    if (!spec) {
      if (card) card.style.display = "none";
      return;
    }
    if (!card) {
      const cfg = document.getElementById("tab-config");
      if (!cfg) return;
      card = document.createElement("div");
      card.id = "devProfileCard";
      card.className = "card";
      card.style.border = "1px solid rgba(56,189,248,0.35)";
      const bar = document.getElementById("trexSendBar");
      cfg.insertBefore(card, bar ? bar.nextSibling : cfg.firstChild);
      lastKey = "";
    }
    card.style.display = "block";
    const key = brand.vendor + cat;
    if (key === lastKey) return; // jangan gambar ulang jika tidak berubah
    lastKey = key;
    const rows = spec.rows.map(r => `<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid rgba(148,163,184,0.12);font-size:11px"><span style="color:#94a3b8">${r[0]}</span><span style="color:#e2e8f0;font-weight:600;text-align:right">${r[1]}</span></div>`).join("");
    card.innerHTML = `<div class="card-title" style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="color:${brand.color}">PANDUAN SERI</span><span style="font-size:10px;color:${brand.color};font-weight:700">${brand.vendor}</span></div><div style="font-size:11px;color:#94a3b8">Contoh seri (model tidak dideteksi):</div><div style="font-size:13px;font-weight:700;color:#f8fafc">${spec.models}</div><div style="font-size:11px;color:#94a3b8;margin-bottom:6px">${spec.cat}</div>${rows}<div style="margin-top:6px;font-size:10.5px;color:#fbbf24">Note: ${spec.note}</div>`;
  }

  setInterval(updateProfileCard, 1200);
})();
