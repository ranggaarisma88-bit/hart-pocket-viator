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
  function getCat(u) {
    u = (u || "").toLowerCase();
    if (u.includes("°c") || u.includes("°f") || u.includes("kelvin") || u.includes("ohm")) return "temp";
    if (u.includes("/s") || u.includes("/m") || u.includes("/h") || u.includes("gpm") || u.includes("lpm") || u.includes("kg/")) return "flow";
    if (u === "%" || u === "m" || u === "mm" || u === "cm" || u === "ft" || u === "in") return "level";
    return "press";
  }

  function updateProfileCard() {
    const st = document.getElementById("btStatus");
    const conn = st && st.textContent.toUpperCase().includes("CONNECTED") && !st.textContent.toUpperCase().includes("DISCONNECTED");
    let card = document.getElementById("devProfileCard");
    if (!conn || !window.HART || !window.HART.longAddr) {
      if (card) card.style.display = "none";
      return;
    }
    const mfrId = window.HART.longAddr[0] & 0x3F;
    const brand = HART_PROFILES[mfrId];
    if (!brand) {
      if (card) card.style.display = "none";
      return;
    }
    const cat = getCat(document.getElementById("pvUnit")?.textContent);
    const spec = brand[cat] || brand.press;
    if (!card) {
      const cfg = document.getElementById("tab-config");
      if (!cfg) return;
      card = document.createElement("div");
      card.id = "devProfileCard";
      card.className = "card";
      card.style.border = "1px solid rgba(56,189,248,0.35)";
      const bar = document.getElementById("trexSendBar");
      cfg.insertBefore(card, bar ? bar.nextSibling : cfg.firstChild);
    }
    const rows = spec.rows.map(r => `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid rgba(148,163,184,0.12);font-size:11px"><span style="color:#94a3b8">${r[0]}</span><span style="color:#e2e8f0;font-weight:600">${r[1]}</span></div>`).join("");
    card.innerHTML = `<div class="card-title" style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="color:${brand.color}">INSTRUMENT PROFILE</span><span style="font-size:10px;color:${brand.color};font-weight:700">${brand.vendor}</span></div><div style="font-size:13px;font-weight:700;color:#f8fafc">${spec.models}</div><div style="font-size:11px;color:#94a3b8;margin-bottom:6px">${spec.cat}</div>${rows}<div style="margin-top:6px;font-size:10.5px;color:#fbbf24">Note: ${spec.note}</div>`;
    card.style.display = "block";
  }

  setInterval(updateProfileCard, 1200);
})();
