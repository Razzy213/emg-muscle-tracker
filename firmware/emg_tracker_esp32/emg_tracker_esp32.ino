/*
 * ============================================================================
 *  EMG Muscle Tracker — ESP32 Firmware (Wemos LOLIN32 Lite + AD8232)
 * ============================================================================
 *  Projekt:   KOL (Komplexe Lernleistung) — Tragbarer 1-Kanal EMG-Muskeltracker
 *  Hardware:  Wemos LOLIN32 Lite (ESP32) + AD8232 Bio-Potenzial-Modul + 1S LiPo
 *
 *  PIN-BELEGUNG (exakt passend zum LOLIN32 Lite):
 *    AD8232 3.3v   ---> LOLIN32 Lite  3V
 *    AD8232 GND    ---> LOLIN32 Lite  G
 *    AD8232 OUTPUT ---> LOLIN32 Lite  34  (GPIO34 / ADC1_CH6 — BLE-kompatibel!)
 *    AD8232 LO+    ---> LOLIN32 Lite  32  (optional: Lead-Off-Erkennung +)
 *    AD8232 LO-    ---> LOLIN32 Lite  33  (optional: Lead-Off-Erkennung -)
 *    Onboard LED   ---> LOLIN32 Lite  22  (Active-LOW Status-LED auf dem Board)
 *
 *  SIGNALVERARBEITUNG (DSP-Pipeline bei 500 Hz Abtastrate):
 *    1. 12-Bit ADC-Messung alle 2 ms (500 Hz) mit 11 dB Daempfung (0..3,3 V)
 *    2. 2. Ordnung Butterworth Hochpassfilter (fc = 15 Hz):
 *       Entfernt den ~1,65 V DC-Offset des AD8232 und langsame Bewegungsartefakte.
 *    3. 2. Ordnung IIR 50-Hz-Notch-Filter (Q = 6):
 *       Filtert 50-Hz-Netzbrummen (europaeisches Stromnetz) vollstaendig heraus.
 *    4. Gleichrichtung & Gleitender RMS (Root Mean Square) ueber 100 ms (50 Samples)
 *       + exponentielle Huellkurven-Glaettung (Envelope):
 *       Erzeugt ein sauberes, glattes Muskelaktivitaetssignal ab ~0 in Ruhe.
 *    5. Uebertragung alle 20 ms (50 Hz) per Bluetooth Low Energy (BLE) an die
 *       Handy-App (PWA) sowie per USB-Serial (115200 Baud) fuer Arduino Serial
 *       Plotter & Web Serial.
 *
 *  SICHERHEITSHINWEIS:
 *    Koepermessungen mit aufgeklebten Elektroden IMMER im reinen LiPo-Akkubetrieb
 *    durchfuehren — NIEMALS waehrend der ESP32 per USB mit einem Netzteil oder
 *    am Stromnetz haengenden PC verbunden ist!
 * ============================================================================
 */

#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <math.h>

// -------------------- Hardware-Pins (LOLIN32 Lite) --------------------
static const int PIN_EMG_OUT   = 34;  // ADC1_CH6 (Input-only, stoerungsfrei bei BLE)
static const int PIN_LO_PLUS   = 32;  // AD8232 LO+ (HIGH = Elektrode geloest)
static const int PIN_LO_MINUS  = 33;  // AD8232 LO- (HIGH = Elektrode geloest)
static const int PIN_LED       = 22;  // Onboard LED auf LOLIN32 Lite (LOW = AN)

// -------------------- Abtast- und Senderaten --------------------------
static const uint32_t SAMPLE_INTERVAL_US = 2000;   // 500 Hz Abtastrate (2 ms)
static const uint32_t SEND_INTERVAL_MS   = 20;     // 50 Hz Paketrate (alle 20 ms)
static const int      RMS_WINDOW_SIZE    = 50;     // 50 Samples @ 500 Hz = 100 ms RMS-Fenster

// -------------------- BLE-Konfiguration -------------------------------
static const char* BLE_DEVICE_NAME   = "EMG-Muscle-Tracker";
static const char* SERVICE_UUID      = "e3a10001-7b4d-4c8a-9f21-8e6b4c2d1000";
static const char* EMG_DATA_UUID     = "e3a10002-7b4d-4c8a-9f21-8e6b4c2d1000";
static const char* EMG_CTRL_UUID     = "e3a10003-7b4d-4c8a-9f21-8e6b4c2d1000";

// -------------------- Kompaktes 12-Byte BLE-Paket ---------------------
// Little-Endian (identisch zu ESP32 & JavaScript DataView(..., true))
struct __attribute__((packed)) EmgPacket {
  uint32_t timestampMs;  // 0..3: Zeitstempel in ms (millis())
  uint16_t rawAdc;       // 4..5: Aktueller Roh-ADC-Wert (0..4095)
  uint16_t rmsEnv;       // 6..7: Geglaettete RMS-Huellkurve (0..4095)
  uint16_t peakEnv;      // 8..9: Maximaler gleichgerichteter Ausschlag im 20-ms-Fenster
  uint8_t  flags;        // 10:   Bit0=LO+, Bit1=LO-, Bit2=Notch50Hz, Bit3=HPF15Hz
  uint8_t  seq;          // 11:   Fortlaufende Paketnummer (0..255)
};

// -------------------- Biquad-Filter-Struktur (Direct Form II Transposed) ----
struct BiquadFilter {
  float b0, b1, b2, a1, a2;
  float z1 = 0.0f;
  float z2 = 0.0f;

  inline float process(float x) {
    float y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    return y;
  }

  inline void reset() {
    z1 = 0.0f;
    z2 = 0.0f;
  }
};

// Exakt berechnete Filterkoeffizienten fuer fs = 500 Hz:
// 2. Ordnung Butterworth Hochpass (fc = 15 Hz, Q = 0.7071):
//   -87 dB bei 0.1 Hz (DC), -47 dB bei 1 Hz, -3 dB bei 15 Hz, ~0 dB ab 25 Hz
static BiquadFilter hpf15Hz = {
  0.87518309f, -1.75036618f, 0.87518309f,
  -1.73472577f, 0.76600660f, 0.0f, 0.0f
};

// 2. Ordnung IIR Notch-Filter (f0 = 50 Hz, Q = 6.0):
//   -180 dB Sperrdaempfung bei exakt 50 Hz (deutsches Stromnetz)
static BiquadFilter notch50Hz = {
  0.95330511f, -1.54248007f, 0.95330511f,
  -1.54248007f, 0.90661022f, 0.0f, 0.0f
};

// -------------------- Laufzeit-Zustand --------------------------------
static BLEServer*         pServer   = nullptr;
static BLECharacteristic* pDataChar = nullptr;
static BLECharacteristic* pCtrlChar = nullptr;

static volatile bool deviceConnected    = false;
static bool          oldDeviceConnected = false;
static uint32_t      disconnectTimeMs   = 0;

static volatile bool filterHpfEnabled   = true;
static volatile bool filterNotchEnabled = true;
static volatile uint32_t identifyUntilMs = 0;

// Gleitender RMS-Ringpuffer (100 ms bei 500 Hz)
static float    rmsSqBuf[RMS_WINDOW_SIZE];
static int      rmsIdx = 0;
static float    rmsSqSum = 0.0f;
static float    smoothEnvelope = 0.0f;
static float    windowPeakAbs  = 0.0f;
static uint16_t latestRawAdc   = 2048;
static float    dcFallbackMean = 2048.0f;

static uint32_t lastSampleUs = 0;
static uint32_t lastSendMs   = 0;
static uint8_t  packetSeq    = 0;

// -------------------- BLE Callbacks -----------------------------------
class TrackerServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* server) override {
    deviceConnected = true;
  }

  void onDisconnect(BLEServer* server) override {
    deviceConnected = false;
    disconnectTimeMs = millis();
  }
};

class TrackerCtrlCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* characteristic) override {
    // getData() + getLength() funktioniert in ESP32 Arduino Core 2.x UND 3.x!
    const uint8_t* data = characteristic->getData();
    size_t len = characteristic->getLength();
    if (data == nullptr || len == 0) return;

    for (size_t i = 0; i < len; i++) {
      char cmd = static_cast<char>(data[i]);
      switch (cmd) {
        case 'N': filterNotchEnabled = true;  notch50Hz.reset(); break;
        case 'n': filterNotchEnabled = false; break;
        case 'H': filterHpfEnabled   = true;  hpf15Hz.reset();   break;
        case 'h': filterHpfEnabled   = false; break;
        case 'B': identifyUntilMs    = millis() + 2000;          break;
        case 'R':
          hpf15Hz.reset();
          notch50Hz.reset();
          break;
        default:
          break;
      }
    }
  }
};

// -------------------- Hilfsfunktionen ---------------------------------
static inline void setStatusLed(bool on) {
  // LOLIN32 Lite Onboard-LED ist Active-LOW (LOW = leuchtet)
  digitalWrite(PIN_LED, on ? LOW : HIGH);
}

static void updateLedPattern(uint32_t nowMs, bool leadOff) {
  if (nowMs < identifyUntilMs) {
    // Schnelles Blinken zum Geraet-Identifizieren aus der App
    setStatusLed(((nowMs / 100) % 2) == 0);
    return;
  }
  if (leadOff) {
    // Doppelblink-Warnmuster bei geloester Elektrode
    uint32_t phase = nowMs % 1000;
    bool on = (phase < 100) || (phase >= 200 && phase < 300);
    setStatusLed(on);
    return;
  }
  if (deviceConnected) {
    // Dauerhaft AN bei aktiver BLE-Verbindung
    setStatusLed(true);
  } else {
    // Ruhiges Herzschlag-Blinken waehrend BLE-Advertising (wartet auf Handy)
    setStatusLed((nowMs % 1500) < 150);
  }
}

static void setupBle() {
  BLEDevice::init(BLE_DEVICE_NAME);
  BLEDevice::setPower(ESP_PWR_LVL_P6);  // Stabile Verbindung im Gym

  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new TrackerServerCallbacks());

  BLEService* pService = pServer->createService(SERVICE_UUID);

  pDataChar = pService->createCharacteristic(
    EMG_DATA_UUID,
    BLECharacteristic::PROPERTY_NOTIFY | BLECharacteristic::PROPERTY_READ
  );
  pDataChar->addDescriptor(new BLE2902());

  pCtrlChar = pService->createCharacteristic(
    EMG_CTRL_UUID,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  pCtrlChar->setCallbacks(new TrackerCtrlCallbacks());

  pService->start();

  BLEAdvertising* pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);  // Optimale Verbindungsintervalle
  pAdvertising->setMinPreferred(0x12);
  BLEDevice::startAdvertising();
}

// -------------------- Setup -------------------------------------------
void setup() {
  Serial.begin(115200);
  delay(200);

  // LED initialisieren
  pinMode(PIN_LED, OUTPUT);
  setStatusLed(false);

  // ADC fuer GPIO34 (ADC1_CH6) auf 12 Bit (0..4095) und 0..3,3 V einstellen
  analogReadResolution(12);
  analogSetPinAttenuation(PIN_EMG_OUT, ADC_11db);

  // INPUT_PULLDOWN verhindert Fehlalarme, falls LO+/LO- noch nicht verkabelt sind!
  // Sobald LO+/LO- verbunden sind, zieht der AD8232 bei geloester Elektrode auf 3,3 V (HIGH).
  pinMode(PIN_LO_PLUS,  INPUT_PULLDOWN);
  pinMode(PIN_LO_MINUS, INPUT_PULLDOWN);

  // RMS-Puffer mit 0 initialisieren
  for (int i = 0; i < RMS_WINDOW_SIZE; i++) {
    rmsSqBuf[i] = 0.0f;
  }

  // Anfangs-Baseline einmessen (50 ms), damit der Filter ohne Einschwing-Sprung startet
  float sum = 0.0f;
  for (int i = 0; i < 25; i++) {
    sum += analogRead(PIN_EMG_OUT);
    delay(2);
  }
  dcFallbackMean = sum / 25.0f;

  // Filter kurz einschwingen lassen
  for (int i = 0; i < 100; i++) {
    float x = static_cast<float>(analogRead(PIN_EMG_OUT)) - dcFallbackMean;
    hpf15Hz.process(x);
    notch50Hz.process(0.0f);
  }

  setupBle();

  lastSampleUs = micros();
  lastSendMs   = millis();

  Serial.println("# EMG-Muscle-Tracker bereit (BLE: EMG-Muscle-Tracker, 500Hz DSP)");
}

// -------------------- Hauptschleife -----------------------------------
void loop() {
  const uint32_t nowUs = micros();
  const uint32_t nowMs = millis();

  // 1) Exakte 500-Hz-Abtastung (alle 2000 us)
  if ((uint32_t)(nowUs - lastSampleUs) >= SAMPLE_INTERVAL_US) {
    lastSampleUs += SAMPLE_INTERVAL_US;
    // Falls wir stark hinterherhinken (z.B. nach BLE-Event), auf nowUs synchronisieren
    if ((uint32_t)(nowUs - lastSampleUs) > SAMPLE_INTERVAL_US * 4) {
      lastSampleUs = nowUs;
    }

    uint16_t raw = analogRead(PIN_EMG_OUT);
    latestRawAdc = raw;

    // Langsame DC-Mittellinie schaetzen (fuer den Fall, dass HPF per App deaktiviert wird)
    dcFallbackMean += 0.002f * (static_cast<float>(raw) - dcFallbackMean);
    float sig = static_cast<float>(raw) - dcFallbackMean;

    // Schritt A: 15-Hz-Hochpassfilter (entfernt DC-Drift & Bewegungsartefakte)
    if (filterHpfEnabled) {
      sig = hpf15Hz.process(sig);
    }

    // Schritt B: 50-Hz-Notch-Filter (entfernt deutsches Netzbrummen)
    if (filterNotchEnabled) {
      sig = notch50Hz.process(sig);
    }

    // Schritt C: Vollweggleichrichtung (Betrag) + Gleitender RMS ueber 100 ms
    float absSig = fabsf(sig);
    if (absSig > windowPeakAbs) {
      windowPeakAbs = absSig;
    }

    float sq = sig * sig;
    rmsSqSum -= rmsSqBuf[rmsIdx];
    rmsSqBuf[rmsIdx] = sq;
    rmsSqSum += sq;
    if (rmsSqSum < 0.0f) rmsSqSum = 0.0f;  // Schutz gegen Fliesskomma-Drift
    rmsIdx = (rmsIdx + 1) % RMS_WINDOW_SIZE;

    float rms = sqrtf(rmsSqSum / static_cast<float>(RMS_WINDOW_SIZE));

    // Sanfte Huellkurven-Glaettung (EMA) fuer einen ruhigen Live-Graphen
    smoothEnvelope += 0.12f * (rms - smoothEnvelope);
  }

  // 2) Alle 20 ms (50 Hz) Daten ueber BLE und Serial senden
  if ((uint32_t)(nowMs - lastSendMs) >= SEND_INTERVAL_MS) {
    lastSendMs = nowMs;

    bool loPlus  = (digitalRead(PIN_LO_PLUS)  == HIGH);
    bool loMinus = (digitalRead(PIN_LO_MINUS) == HIGH);
    bool leadOff = loPlus || loMinus;

    uint16_t envOut  = static_cast<uint16_t>(min(4095.0f, smoothEnvelope * 2.0f));
    uint16_t peakOut = static_cast<uint16_t>(min(4095.0f, windowPeakAbs));
    windowPeakAbs = 0.0f;  // Fuer naechstes 20-ms-Fenster zuruecksetzen

    // Bei geloester Elektrode Huellkurve auf 0 zwingen, damit keine falschen Reps entstehen
    if (leadOff) {
      envOut = 0;
      peakOut = 0;
    }

    uint8_t flags = 0;
    if (loPlus)             flags |= 0x01;
    if (loMinus)            flags |= 0x02;
    if (filterNotchEnabled) flags |= 0x04;
    if (filterHpfEnabled)   flags |= 0x08;

    EmgPacket pkt;
    pkt.timestampMs = nowMs;
    pkt.rawAdc      = latestRawAdc;
    pkt.rmsEnv      = envOut;
    pkt.peakEnv     = peakOut;
    pkt.flags       = flags;
    pkt.seq         = packetSeq++;

    // Per BLE an die Handy-App senden
    if (deviceConnected) {
      pDataChar->setValue(reinterpret_cast<uint8_t*>(&pkt), sizeof(EmgPacket));
      pDataChar->notify();
    }

    // Per USB-Serial ausgeben (kompatibel mit Arduino IDE 2 Serial Plotter & Web Serial!)
    // Format: Raw:2045,Env:128,Peak:190,Flags:12
    Serial.print("Raw:");
    Serial.print(pkt.rawAdc);
    Serial.print(",Env:");
    Serial.print(pkt.rmsEnv);
    Serial.print(",Peak:");
    Serial.print(pkt.peakEnv);
    Serial.print(",Flags:");
    Serial.println(pkt.flags);

    updateLedPattern(nowMs, leadOff);
  }

  // 3) BLE-Advertising nach Trennung sauber neu starten
  if (!deviceConnected && oldDeviceConnected) {
    if ((uint32_t)(nowMs - disconnectTimeMs) > 500) {
      pServer->startAdvertising();
      oldDeviceConnected = false;
    }
  }
  if (deviceConnected && !oldDeviceConnected) {
    oldDeviceConnected = true;
  }

  // 4) Optionale Befehle ueber USB-Serial (identisch zu BLE-Steuerung)
  while (Serial.available() > 0) {
    char cmd = static_cast<char>(Serial.read());
    if (cmd == 'N') { filterNotchEnabled = true;  notch50Hz.reset(); }
    if (cmd == 'n') { filterNotchEnabled = false; }
    if (cmd == 'H') { filterHpfEnabled   = true;  hpf15Hz.reset(); }
    if (cmd == 'h') { filterHpfEnabled   = false; }
    if (cmd == 'B') { identifyUntilMs    = nowMs + 2000; }
  }
}
