/**
 * Einheitlicher Sensor-Treiber für den EMG Muscle Tracker.
 * Unterstützt 3 Datenquellen:
 *  1. Bluetooth Low Energy (Web Bluetooth) -> drahtlos mit ESP32 LOLIN32 Lite (Gym-Betrieb)
 *  2. USB Serial (Web Serial)              -> Tisch-Test am PC/Mac (ohne Elektroden am Körper!)
 *  3. Realistischer Demo-Simulator         -> Offline-Test & KOL-Präsentation ohne Hardware
 */

export const BLE_UUIDS = {
  DEVICE_NAME: 'EMG-Muscle-Tracker',
  SERVICE: 'e3a10001-7b4d-4c8a-9f21-8e6b4c2d1000',
  DATA_CHAR: 'e3a10002-7b4d-4c8a-9f21-8e6b4c2d1000',
  CTRL_CHAR: 'e3a10003-7b4d-4c8a-9f21-8e6b4c2d1000',
};

export class SensorConnection {
  constructor({ onSample, onStatusChange }) {
    this.onSample = onSample;
    this.onStatusChange = onStatusChange;

    this.mode = 'disconnected'; // 'disconnected' | 'ble' | 'serial' | 'demo'
    this.deviceName = '';

    // BLE handles
    this.bleDevice = null;
    this.bleDataChar = null;
    this.bleCtrlChar = null;

    // Serial handles
    this.serialPort = null;
    this.serialReader = null;
    this.serialAbort = false;
    this._serialDc = 2048;
    this._serialEnv = 0;

    // Demo simulator state
    this.simTimer = null;
    this.simStartMs = 0;
    this.simSeq = 0;
    this.simAutoSet = true;
    this.simManualFlex = false;
    this.simLeadOff = false;
    this.simWeightKg = 10;
    this.simRepIndex = 0;
    this.simPhaseMs = 0;
    this.simSmooth = 48;
  }

  _emitStatus(mode, detail = '') {
    this.mode = mode;
    if (this.onStatusChange) {
      this.onStatusChange({ mode, deviceName: this.deviceName, detail });
    }
  }

  // -------------------- 1. WEB BLUETOOTH (BLE) --------------------
  static isBleSupported() {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  async connectBle() {
    if (!SensorConnection.isBleSupported()) {
      throw new Error(
        'Web Bluetooth wird in diesem Browser nicht unterstützt. Nutze Chrome auf Android (Galaxy S23 Ultra) oder Desktop-Chrome über HTTPS / localhost.'
      );
    }

    await this.disconnect();

    this._emitStatus('connecting', 'Suche EMG-Muscle-Tracker per BLE...');

    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [
          { namePrefix: 'EMG-Muscle' },
          { services: [BLE_UUIDS.SERVICE] },
        ],
        optionalServices: [BLE_UUIDS.SERVICE],
      });

      this.bleDevice = device;
      this.deviceName = device.name || BLE_UUIDS.DEVICE_NAME;
      device.addEventListener('gattserverdisconnected', () => {
        if (this.mode === 'ble') {
          this._emitStatus('disconnected', 'BLE-Verbindung getrennt');
        }
      });

      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(BLE_UUIDS.SERVICE);
      this.bleDataChar = await service.getCharacteristic(BLE_UUIDS.DATA_CHAR);
      this.bleCtrlChar = await service.getCharacteristic(BLE_UUIDS.CTRL_CHAR);

      await this.bleDataChar.startNotifications();
      this.bleDataChar.addEventListener('characteristicvaluechanged', (ev) => {
        this._handleBlePacket(ev.target.value);
      });

      this._emitStatus('ble', `Verbunden mit ${this.deviceName}`);
    } catch (err) {
      this._emitStatus('disconnected', err.message || 'BLE-Verbindung abgebrochen');
      throw err;
    }
  }

  _handleBlePacket(dataView) {
    if (!dataView || dataView.byteLength < 12) return;
    const timestampMs = dataView.getUint32(0, true);
    const rawAdc = dataView.getUint16(4, true);
    const rmsEnv = dataView.getUint16(6, true);
    const peakEnv = dataView.getUint16(8, true);
    const flags = dataView.getUint8(10);
    const seq = dataView.getUint8(11);

    this.onSample({
      timestampMs,
      receivedAt: Date.now(),
      rawAdc,
      rmsEnv,
      peakEnv,
      loPlus: Boolean(flags & 0x01),
      loMinus: Boolean(flags & 0x02),
      leadOff: Boolean(flags & 0x03),
      notchEnabled: Boolean(flags & 0x04),
      hpfEnabled: Boolean(flags & 0x08),
      seq,
      source: 'ble',
    });
  }

  async sendCommand(cmdChar) {
    const bytes = new TextEncoder().encode(cmdChar);
    if (this.mode === 'ble' && this.bleCtrlChar) {
      if (this.bleCtrlChar.writeValueWithoutResponse) {
        await this.bleCtrlChar.writeValueWithoutResponse(bytes);
      } else {
        await this.bleCtrlChar.writeValue(bytes);
      }
      return true;
    }
    if (this.mode === 'serial' && this.serialPort && this.serialPort.writable) {
      const writer = this.serialPort.writable.getWriter();
      try {
        await writer.write(bytes);
      } finally {
        writer.releaseLock();
      }
      return true;
    }
    return false;
  }

  // -------------------- 2. WEB SERIAL (USB) --------------------
  static isSerialSupported() {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  async connectSerial() {
    if (!SensorConnection.isSerialSupported()) {
      throw new Error('Web Serial wird nur in Desktop-Chrome / Edge unterstützt.');
    }

    await this.disconnect();
    this._emitStatus('connecting', 'Wähle ESP32 USB-Port...');

    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      this.serialPort = port;
      this.deviceName = 'ESP32 USB (115200)';
      this.serialAbort = false;
      this._emitStatus('serial', 'Verbunden per USB-Serial (nur Tisch-Test!)');
      this._readSerialLoop(port);
    } catch (err) {
      this._emitStatus('disconnected', err.message || 'USB-Verbindung abgebrochen');
      throw err;
    }
  }

  async _readSerialLoop(port) {
    const decoder = new TextDecoderStream();
    const pipePromise = port.readable.pipeTo(decoder.writable).catch(() => {});
    const reader = decoder.readable.getReader();
    this.serialReader = reader;
    let buffer = '';

    try {
      while (!this.serialAbort) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || line.startsWith('#')) continue;
          this._parseSerialLine(line);
        }
      }
    } catch (_) {
      // Port closed
    } finally {
      try {
        reader.releaseLock();
      } catch (_) {}
      await pipePromise;
      if (this.mode === 'serial') {
        this._emitStatus('disconnected', 'USB getrennt');
      }
    }
  }

  _parseSerialLine(line) {
    const now = Date.now();
    // Format unserer Firmware: Raw:2045,Env:128,Peak:190,Flags:12
    const match = line.match(/Raw:(\d+),Env:(\d+),Peak:(\d+),Flags:(\d+)/i);
    if (match) {
      const rawAdc = Number(match[1]);
      const rmsEnv = Number(match[2]);
      const peakEnv = Number(match[3]);
      const flags = Number(match[4]);
      this.onSample({
        timestampMs: now,
        receivedAt: now,
        rawAdc,
        rmsEnv,
        peakEnv,
        loPlus: Boolean(flags & 0x01),
        loMinus: Boolean(flags & 0x02),
        leadOff: Boolean(flags & 0x03),
        notchEnabled: Boolean(flags & 0x04),
        hpfEnabled: Boolean(flags & 0x08),
        seq: (this.simSeq++) & 0xff,
        source: 'serial',
      });
      return;
    }

    // Fallback: Einfacher analogRead()-Wert (wie alter Prototyp-Sketch)
    const val = Number(line);
    if (!Number.isNaN(val) && Number.isFinite(val)) {
      this._serialDc += 0.02 * (val - this._serialDc);
      const rectified = Math.abs(val - this._serialDc);
      this._serialEnv += 0.18 * (rectified * 2.0 - this._serialEnv);
      this.onSample({
        timestampMs: now,
        receivedAt: now,
        rawAdc: Math.round(val),
        rmsEnv: Math.round(this._serialEnv),
        peakEnv: Math.round(rectified),
        loPlus: false,
        loMinus: false,
        leadOff: false,
        notchEnabled: false,
        hpfEnabled: false,
        seq: (this.simSeq++) & 0xff,
        source: 'serial',
      });
    }
  }

  // -------------------- 3. DEMO / SIMULATIONS-MODUS --------------------
  async startDemo() {
    await this.disconnect();
    this.deviceName = 'Demo-Simulator (50 Hz)';
    this.simStartMs = performance.now();
    this.simRepIndex = 0;
    this.simPhaseMs = 0;
    this.simSmooth = 45;
    this._emitStatus('demo', 'Simulationsmodus aktiv (ideal zum Testen & Vorführen)');

    this.simTimer = setInterval(() => {
      const dt = 20;
      const elapsed = Math.round(performance.now() - this.simStartMs);
      this.simPhaseMs += dt;

      if (this.simLeadOff) {
        this.onSample({
          timestampMs: elapsed,
          receivedAt: Date.now(),
          rawAdc: 4095,
          rmsEnv: 0,
          peakEnv: 0,
          loPlus: true,
          loMinus: false,
          leadOff: true,
          notchEnabled: true,
          hpfEnabled: true,
          seq: (this.simSeq++) & 0xff,
          source: 'demo',
        });
        return;
      }

      // Gewicht beeinflusst Ziel-Amplitude (demonstriert H2: 5 / 10 / 15 kg!)
      const loadFactor = Math.min(1.18, Math.max(0.45, 0.35 + this.simWeightKg * 0.048));
      // Ermüdung über den Satz (demonstriert H3: Amplitude steigt gegen Satzende!)
      const fatigueBoost = 1.0 + Math.min(0.24, this.simRepIndex * 0.028);

      let activation = 0; // 0..1
      if (this.simManualFlex) {
        activation = 0.85 * loadFactor;
      } else if (this.simAutoSet) {
        // Realistischer Gym-Zyklus: 3,4 Sekunden pro Wiederholung
        // 0..1000ms Ruhe | 1000..2000ms Konzentrisch | 2000..2350ms Peak Hold | 2350..3400ms Exzentrisch
        const cycle = 3400;
        const p = this.simPhaseMs % cycle;
        if (this.simPhaseMs >= cycle) {
          this.simPhaseMs -= cycle;
          this.simRepIndex = (this.simRepIndex + 1) % 12;
        }
        if (p >= 1000 && p < 2000) {
          const t = (p - 1000) / 1000;
          activation = Math.sin((t * Math.PI) / 2);
        } else if (p >= 2000 && p < 2350) {
          activation = 1.0;
        } else if (p >= 2350) {
          const t = (p - 2350) / 1050;
          activation = Math.cos((t * Math.PI) / 2);
        }
        activation = Math.max(0, activation) * loadFactor * fatigueBoost;
      }

      // Physiologisches Grundrauschen + EMG-Burst-Variabilität
      const noise = (Math.random() - 0.5) * 22;
      const targetEnv = 48 + activation * 760 + (activation > 0.1 ? (Math.random() - 0.5) * 90 * activation : 0) + noise;
      this.simSmooth += 0.28 * (Math.max(20, targetEnv) - this.simSmooth);

      // Rohsignal schwingt wie beim echten AD8232 bipolar um ~2048!
      const acSign = Math.sin(elapsed * 0.19) * 0.65 + (Math.random() - 0.5) * 1.4;
      const rawAdc = Math.round(Math.min(4095, Math.max(0, 2048 + acSign * (this.simSmooth * 1.15))));

      this.onSample({
        timestampMs: elapsed,
        receivedAt: Date.now(),
        rawAdc,
        rmsEnv: Math.round(this.simSmooth),
        peakEnv: Math.round(this.simSmooth * (1.15 + Math.random() * 0.2)),
        loPlus: false,
        loMinus: false,
        leadOff: false,
        notchEnabled: true,
        hpfEnabled: true,
        seq: (this.simSeq++) & 0xff,
        source: 'demo',
      });
    }, 20);
  }

  setDemoOptions({ autoSet, manualFlex, leadOff, weightKg }) {
    if (typeof autoSet === 'boolean') this.simAutoSet = autoSet;
    if (typeof manualFlex === 'boolean') this.simManualFlex = manualFlex;
    if (typeof leadOff === 'boolean') this.simLeadOff = leadOff;
    if (typeof weightKg === 'number' && !Number.isNaN(weightKg)) this.simWeightKg = weightKg;
  }

  // -------------------- TRENNEN --------------------
  async disconnect() {
    if (this.simTimer) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
    if (this.bleDevice && this.bleDevice.gatt && this.bleDevice.gatt.connected) {
      try {
        this.bleDevice.gatt.disconnect();
      } catch (_) {}
    }
    this.bleDevice = null;
    this.bleDataChar = null;
    this.bleCtrlChar = null;

    if (this.serialReader) {
      this.serialAbort = true;
      try {
        await this.serialReader.cancel();
      } catch (_) {}
      this.serialReader = null;
    }
    if (this.serialPort) {
      try {
        await this.serialPort.close();
      } catch (_) {}
      this.serialPort = null;
    }

    this.deviceName = '';
    this._emitStatus('disconnected', 'Nicht verbunden');
  }
}
