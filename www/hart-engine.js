const HART_UNITS = {
  1: 'inH2O', 2: 'inHg', 3: 'ftH2O', 4: 'mmH2O', 5: 'mmHg',
  6: 'psi', 7: 'bar', 8: 'mbar', 9: 'g/cm²', 10: 'kg/cm²',
  11: 'Pa', 12: 'kPa', 13: 'torr', 14: 'atm',
  32: '°C', 33: '°F', 34: '°R', 35: 'K',
  39: 'mA', 40: 'gal', 41: 'L', 43: 'm³', 44: 'ft', 45: 'm',
  47: 'in', 48: 'cm', 49: 'mm', 57: '%',
  130: 'ft³/h', 131: 'm³/h', 132: 'gal/min', 138: 'L/min', 143: 'kg/h', 146: 't/h'
};

const HART_MFR = {
  1: 'Acromag', 2: 'Allen-Bradley', 4: 'ABB / Kent-Taylor', 8: 'Analog Devices',
  17: 'Endress+Hauser', 19: 'Fisher Controls', 20: 'Foxboro', 23: 'Honeywell',
  26: 'Krohne', 31: 'Magnetrol', 38: 'Rosemount (Emerson)', 42: 'Siemens',
  47: 'Vega', 55: 'Yokogawa', 62: 'WIKA', 90: 'Endress+Hauser (Ext)', 225: 'Micro Motion'
};

class HartProtocol {
  constructor() {
    this.longAddr = null; // 5-byte unique address
    this.rxBuffer = [];
  }

  calcChecksum(bytes) {
    let xor = 0;
    for (let i = 0; i < bytes.length; i++) xor ^= bytes[i];
    return xor & 0xFF;
  }

  buildShortFrame(cmd, dataBytes = []) {
    // 5 preambles 0xFF + Delimiter 0x02 (Master->Slave Short) + Addr 0x00 + Cmd + Len + Data + Checksum
    const body = [0x02, 0x00, cmd & 0xFF, dataBytes.length & 0xFF, ...dataBytes];
    const chk = this.calcChecksum(body);
    return new Uint8Array([0xFF, 0xFF, 0xFF, 0xFF, 0xFF, ...body, chk]);
  }

  buildLongFrame(cmd, dataBytes = []) {
    if (!this.longAddr || this.longAddr.length !== 5) {
      return this.buildShortFrame(cmd, dataBytes);
    }
    // Delimiter 0x82 (Master->Slave Long Address)
    const body = [0x82, ...this.longAddr, cmd & 0xFF, dataBytes.length & 0xFF, ...dataBytes];
    const chk = this.calcChecksum(body);
    return new Uint8Array([0xFF, 0xFF, 0xFF, 0xFF, 0xFF, ...body, chk]);
  }

  floatToBytes(val) {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setFloat32(0, Number(val), false);
    return Array.from(new Uint8Array(buf));
  }

  bytesToFloat(b0, b1, b2, b3) {
    const buf = new ArrayBuffer(4);
    const view = new DataView(buf);
    view.setUint8(0, b0);
    view.setUint8(1, b1);
    view.setUint8(2, b2);
    view.setUint8(3, b3);
    return view.getFloat32(0, false);
  }

  decodePackedAscii(bytes) {
    let out = '';
    for (let i = 0; i + 2 < bytes.length; i += 3) {
      const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      const chars = [(v >> 18) & 0x3F, (v >> 12) & 0x3F, (v >> 6) & 0x3F, v & 0x3F];
      for (const c of chars) {
        out += String.fromCharCode(c < 32 ? c + 64 : c);
      }
    }
    return out.trim();
  }

  parseFrames(incomingBytes) {
    for (const b of incomingBytes) this.rxBuffer.push(b & 0xFF);
    const frames = [];

    while (this.rxBuffer.length >= 7) {
      // Skip leading 0xFF preambles
      while (this.rxBuffer.length > 0 && this.rxBuffer[0] === 0xFF) {
        this.rxBuffer.shift();
      }
      if (this.rxBuffer.length < 6) break;

      const delim = this.rxBuffer[0];
      const isLong = (delim & 0x80) !== 0;
      const addrLen = isLong ? 5 : 1;
      const headerLen = 1 + addrLen + 2; // delim + addr + cmd + byteCount
      if (this.rxBuffer.length < headerLen + 1) break;

      const byteCount = this.rxBuffer[1 + addrLen + 1];
      const totalLen = headerLen + byteCount + 1; // +1 checksum
      if (this.rxBuffer.length < totalLen) break;

      const raw = this.rxBuffer.slice(0, totalLen);
      const calcChk = this.calcChecksum(raw.slice(0, totalLen - 1));
      const rxChk = raw[totalLen - 1];

      if (calcChk !== rxChk) {
        // Invalid frame, shift 1 byte and resync
        this.rxBuffer.shift();
        continue;
      }

      this.rxBuffer.splice(0, totalLen);
      const addr = raw.slice(1, 1 + addrLen);
      const cmd = raw[1 + addrLen];
      const payload = raw.slice(headerLen, totalLen - 1);
      const respCode = payload[0] || 0;
      const devStatus = payload[1] || 0;
      const data = payload.slice(2);

      frames.push({ delim, isLong, addr, cmd, respCode, devStatus, data });
    }
    return frames;
  }
}

window.HART = new HartProtocol();
window.HART_UNITS = HART_UNITS;
window.HART_MFR = HART_MFR;

HartProtocol.prototype.encodePackedAscii = function(str, byteLen = 6) {
  const n = Math.floor((byteLen * 4) / 3);
  const t = (str || "").toUpperCase().padEnd(n, " ").slice(0, n);
  const o = [];
  for (let i = 0; i < t.length; i += 4) {
    const c = [0,1,2,3].map(k => (t.charCodeAt(i + k) || 32) & 63);
    const v = (c[0] << 18) | (c[1] << 12) | (c[2] << 6) | c[3];
    o.push((v >> 16) & 255, (v >> 8) & 255, v & 255);
  }
  return o.slice(0, byteLen);
};
