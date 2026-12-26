// Modem USB Endress+Hauser Commubox FXA195 lewat kabel OTG.
// Butuh plugin native: npm install cordovarduino && npx cap sync android
// Bentuk fungsinya dibuat sama dengan bluetoothSerial supaya app.js bisa memakai keduanya.
const FXA195_ID = 'usb:fxa195';
// Jika HP tidak mengenali modem, isi angka VID/PID dari aplikasi "USB Device Info", mis. { vid: 0x0403, pid: 0x6001 }
const FXA195_USB = { vid: null, pid: null };

window.FXA195 = {
  connect(id, ok, fail) {
    const s = window.serial;
    if (!s) { fail('Plugin USB serial (cordovarduino) belum terpasang di APK'); return; }
    const opts = FXA195_USB.vid ? { vid: FXA195_USB.vid, pid: FXA195_USB.pid, driver: 'FtdiSerialDriver' } : {};
    s.requestPermission(opts, () => {
      // HART: 1200 baud, 8 data bit, parity ganjil, 1 stop bit
      s.open({ baudRate: 1200, dataBits: 8, stopBits: 1, parity: 1, dtr: true, rts: false, sleepOnPause: false }, ok, fail);
    }, fail);
  },
  subscribeRawData(onData, fail) { window.serial.registerReadCallback(onData, fail); },
  write(buffer, ok, fail) {
    const hex = Array.from(new Uint8Array(buffer)).map(b => b.toString(16).padStart(2, '0')).join('');
    window.serial.writeHex(hex, ok, fail);
  },
  disconnect(ok, fail) { window.serial.close(ok, fail); }
};
