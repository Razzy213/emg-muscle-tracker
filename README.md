<div align="center">

# EMG Muscle Tracker
### Wearable ESP32 Bio-Telemetry, 500 Hz Real-Time DSP, 3D-Printed Enclosure & Web Bluetooth Gym PWA

[![ESP32 BLE](https://img.shields.io/badge/Hardware-ESP32%20LOLIN32%20Lite-0ea5e9?style=for-the-badge&logo=espressif&logoColor=white)](./firmware/emg_tracker_esp32/emg_tracker_esp32.ino)
[![DSP 500Hz](https://img.shields.io/badge/DSP-500%20Hz%20HPF%20%2B%2050%20Hz%20Notch%20%2B%20RMS-10b981?style=for-the-badge)](./firmware/emg_tracker_esp32/emg_tracker_esp32.ino)
[![Web Bluetooth PWA](https://img.shields.io/badge/App-Web%20Bluetooth%20PWA-6366f1?style=for-the-badge&logo=bluetooth&logoColor=white)](./app)
[![3D Case STL](https://img.shields.io/badge/CAD-OpenSCAD%20%2B%20Watertight%20STL-f59e0b?style=for-the-badge)](./blueprint/case_3d)

*Ein selbst entwickelter, ultrakompakter **1-Kanal-EMG-Muskeltracker** auf Basis eines **Wemos LOLIN32 Lite (ESP32)** und eines kostengünstigen **AD8232 Bio-Potenzial-Moduls** — mit Echtzeit-Signalverarbeitung auf dem Mikrocontroller, drahtloser Handy-App (Web Bluetooth), automatischer Wiederholungszählung und 3D-gedrucktem Armband-Gehäuse.*

<br/>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/images/app_live_demo.png" alt="EMG Tracker Mobile PWA — Live Graph & Rep Counter" width="330" /><br/>
      <sub><b>Mobile PWA (Live-Telemetrie):</b> 60fps EMG-Hüllkurve, Schwellenwert-Hysterese, Rep-Counter &amp; Tempo-Coach</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/images/app_blueprint_3d.png" alt="EMG Tracker Mobile PWA — Interactive 3D STL Case & Blueprint" width="330" /><br/>
      <sub><b>Integrierter Blueprint &amp; 3D-STL-Viewer:</b> Interaktive Explosionsansicht &amp; Verdrahtungsplan direkt in der App</sub>
    </td>
  </tr>
</table>

</div>

---

## 🎯 Projektidee & Highlights

Kommerzielle Fitness-EMG-Sensoren kosten häufig mehrere hundert Euro. Ziel dieses Projekts war es, ein **tragbares, batteriebetriebenes Gym-EMG-System** zu entwickeln, das deutlich günstiger ist und dennoch saubere, nutzbare Muskelspannungsdaten in Echtzeit liefert:

- **Low-Cost Bio-Potenzial-Hardware:** Zweitverwendung eines **AD8232 EKG-Frontends** am 12-Bit-ADC1 (`GPIO34`) eines **Wemos LOLIN32 Lite** mit integriertem LiPo-Laderegler.
- **On-Board 500 Hz DSP-Pipeline:** Da der AD8232 ein bipolares Wechselspannungssignal um ~1,65 V ausgibt, verarbeitet die ESP32-Firmware das Rohsignal direkt mit einem **15-Hz-Butterworth-Hochpass**, einem **50-Hz-Notch-Filter (-180 dB Netzbrumm-Unterdrückung)** und einer **100-ms-RMS-Hüllkurve**.
- **Drahtlose Handy-App (PWA):** Verbindet sich via **Web Bluetooth (BLE)** direkt im Smartphone-Browser (Android Chrome / Desktop) — inklusive **3s Ruhe-/MVC-Kalibrierung**, einstellbarem **Rep-Counter mit Hysterese**, **Audio-/Vibrations-Feedback**, **Elektroden-Guide**, **interaktivem 3D-STL-Viewer** und **CSV-Export**.
- **3-teiliges 3D-Gehäuse (Support-frei):** Zweistöckiger Schutzaufbau mit separater **1,5-mm-LiPo-Schutzplatte**, damit kein Lötpin den Akku berühren kann *(aktuell v1 Prototype — CAD-Feintuning folgt)*.

---

## 📸 Hardware-Prototyp (Eigener Aufbau)

Von der Bauteilauswahl über das Verlöten der Pin-Header bis zum ersten funktionierenden Live-Signal-Prototyp:

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/images/proto_parts_flatlay.jpg" alt="Bauteile Übersicht: ESP32, AD8232, TIGA-MED Elektroden, Jumper-Kabel" height="320" /><br/>
      <sub><b>1. Hardware &amp; Teile-Setup:</b> LOLIN32 Lite, AD8232, Ag/AgCl-Elektroden &amp; Jumper-Kabel</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/images/proto_boards_closeup.jpg" alt="Wemos LOLIN32 Lite und AD8232 Breakout vor der Verdrahtung" height="320" /><br/>
      <sub><b>2. Platinen-Layout &amp; Pin-Header:</b> LOLIN32 Lite (JST-PH + USB) &amp; AD8232 Heart Monitor</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/images/proto_wired_topdown.jpg" alt="Verdrahteter Prototyp auf dem Breadboard" height="320" /><br/>
      <sub><b>3. Erste Verdrahtung:</b> 3,3 V, GND &amp; GPIO34 (ADC1_CH6) direkt verbunden</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/images/proto_powered_on.jpg" alt="Funktionierender Prototyp mit aktiver ESP32- und AD8232-LED" height="320" /><br/>
      <sub><b>4. Erfolgreicher Funktionstest:</b> Beide Boards aktiv, erste stabile Spannungswerte ausgelesen</sub>
    </td>
  </tr>
</table>

---

## 📐 Hardware- & Verdrahtungs-Blueprint (Kompakt-Aufbau ohne Breadboard)

Vollständige Stückliste, Sicherheits-Checkliste & Montagehinweise: [**`blueprint/BLUEPRINT.md`**](./blueprint/BLUEPRINT.md)

<p align="center">
  <img src="./blueprint/wiring_diagram.svg" alt="EMG Muscle Tracker Hardware & Wiring Blueprint" width="100%" />
</p>

### Exakte Pin-Belegung

| Leitung | Wemos LOLIN32 Lite | AD8232 / Power | Funktion |
|---|---|---|---|
| **Rot (3,3 V)** | `3V` | `3.3v` | Spannungsversorgung AD8232 |
| **Schwarz (GND)** | `G` | `GND` | Gemeinsame Masse |
| **Gelb (Signal)** | `34` (`ADC1_CH6`) | `OUTPUT` | Analoger EMG-Ausgang (BLE-kompatibler ADC1) |
| **Cyan** *(empfohlen)* | `32` | `LO+` | Lead-Off-Erkennung + (internes `INPUT_PULLDOWN`) |
| **Lila** *(empfohlen)* | `33` | `LO-` | Lead-Off-Erkennung − (internes `INPUT_PULLDOWN`) |
| **LiPo + (Rot)** | `JST-PH (+)` *(außen bei `G`)* | über **SS-12D00G3** an `BAT+` | Ein/Aus-Schiebeschalter |
| **LiPo − (Schwarz)** | `JST-PH (-)` *(innen bei `RST`)* | direkt an `BAT-` | Akku-Masse |

---

## 🧊 3D-Gehäuse-Blueprint (OpenSCAD & druckfertige STL-Dateien)

> **Status:** `v1 Prototype` — kompaktes Armband-Gehäuse (`67 × 59 × 28,5 mm`, `82 mm` inkl. 25-mm-Klettband-Schlaufen), optimiert für **0 % Supports** in PETG / PLA+. *(Aktive Weiterentwicklung / Passform-Anpassung geplant.)*

<p align="center">
  <img src="./blueprint/case_blueprint.svg" alt="3D-Gehäuse Technische Zeichnung" width="100%" />
</p>

| Datei | Beschreibung | Abmessungen | Status |
|---|---|---|---|
| [`emg_case_base.stl`](./blueprint/case_3d/emg_case_base.stl) | Unterschale mit LiPo-Fach, 25-mm-Armband-Schlaufen & Port-Ausschnitten | `82.0 × 59.0 × 26.5 mm` | ✅ Watertight (0 open edges) |
| [`emg_case_divider.stl`](./blueprint/case_3d/emg_case_divider.stl) | 1,5-mm-LiPo-Schutzplatte & PCB-Auflageschienen (`6,5 mm` Pin-Freiraum) | `61.5 × 53.5 × 9.7 mm` | ✅ Watertight (0 open edges) |
| [`emg_case_lid.stl`](./blueprint/case_3d/emg_case_lid.stl) | Klemmdeckel mit 2 Status-LED-Fenstern & Griffrillen (flach für Druck) | `67.0 × 59.0 × 4.0 mm` | ✅ Watertight (0 open edges) |
| [`emg_case.scad`](./blueprint/case_3d/emg_case.scad) | Vollständig parametrischer OpenSCAD-Quellcode | anpassbar in mm | ✅ Editierbar |

---

## ⚙️ Signalverarbeitungs-Architektur (500 Hz DSP → 50 Hz BLE)

```mermaid
flowchart LR
    A["3× Ag/AgCl Pads\n(RA / LA / RL)"] --> B["AD8232 Frontend\n(AC ~1,65 V Offset)"]
    B --> C["ESP32 ADC1 (GPIO34)\n12-Bit @ 500 Hz"]
    C --> D["15 Hz Butterworth\nHochpassfilter"]
    D --> E["50 Hz IIR Notch\n(-180 dB Netzbrumm)"]
    E --> F["Gleichrichtung +\n100 ms RMS-Hüllkurve"]
    F --> G["BLE Notify (50 Hz)\n12-Byte Binärpaket"]
    G --> H["Mobile Web-App (PWA)\nLive-Graph • %MVC • Rep-Counter"]
```

- **BLE GATT Service:** `e3a10001-7b4d-4c8a-9f21-8e6b4c2d1000`
- **Binärpaket (12 Byte Little-Endian @ 50 Hz):** `timestampMs (uint32)` + `rawAdc (uint16)` + `rmsEnv (uint16)` + `peakEnv (uint16)` + `flags (uint8: LO+/LO-/Notch/HPF)` + `seq (uint8)`
- **Bidirektionale Steuerung:** Die App kann 50-Hz-Notch (`N`/`n`), 15-Hz-HPF (`H`/`h`) und die Status-LED (`B`) live auf dem ESP32 umschalten.

---

## 📂 Projektstruktur

```text
├── firmware/
│   ├── emg_tracker_esp32/emg_tracker_esp32.ino   # 500 Hz DSP + BLE + Serial Firmware
│   └── README_FLASHING.md                        # Arduino IDE 2 Flash-Anleitung
├── blueprint/
│   ├── BLUEPRINT.md                              # BOM, Pinout, Sicherheit & Technik-Doku
│   ├── wiring_diagram.svg                        # Vektor-Schaltplan (Kompakt-Aufbau)
│   ├── case_blueprint.svg                        # 3D-Gehäuse Technische Zeichnung
│   └── case_3d/                                  # OpenSCAD, Python STL-Generator & 3 STLs
├── app/                                          # Mobile PWA (Vite + Vanilla ES Modules + Canvas)
│   ├── public/                                   # Manifest, Service Worker, Icons & Blueprint-Assets
│   └── src/
│       ├── core/sensorConnection.js              # Web Bluetooth (BLE) + Web Serial + Demo-Simulator
│       ├── core/emgProcessor.js                  # Ruhe/MVC-Kalibrierung, Rep-Counter & CSV-Export
│       ├── data/exercises.js                     # Gym-Übungen & SENIAM-Elektroden-Atlas
│       └── ui/                                   # 60fps Live-Oszilloskop & 3D-STL-Viewer
├── docs/images/                                  # Hardware-Prototyp-Fotos & App-Screenshots
└── .github/workflows/deploy-pages.yml            # Automatisches GitHub-Pages-PWA-Deployment
```

---

## 🚀 Schnellstart

### 1. ESP32-Firmware flashen
Folge der Schritt-für-Schritt-Anleitung in [`firmware/README_FLASHING.md`](./firmware/README_FLASHING.md) für **Arduino IDE 2** (`Board: WEMOS LOLIN32 Lite`).

### 2. Mobile PWA lokal starten
```bash
cd app
npm install
npm run dev
```

### 3. Direkt auf dem Smartphone (Web Bluetooth via HTTPS)
Aktiviere im Repo unter **Settings → Pages → Build and deployment → Source: `GitHub Actions`**. Der Workflow [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) baut und veröffentlicht die PWA automatisch über HTTPS — anschließend in **Android Chrome** öffnen und über **„Zum Startbildschirm hinzufügen“** installieren.

---

## ⚠️ Sicherheitshinweis

- **Körpermessungen mit Klebe-Elektroden IMMER ausschließlich im reinen 1S-LiPo-Akkubetrieb durchführen!**
- **Niemals** Elektroden am Körper tragen, während der ESP32 per Micro-USB mit einem PC, Laptop-Netzteil oder USB-Ladegerät verbunden ist.
- Vor dem ersten Anschließen eines LiPo-Akkus unbedingt die **JST-PH 2,0 mm Polarität** am LOLIN32 Lite prüfen (`+` außen bei `G`, `−` innen bei `RST`).
- Dieses Projekt ist ein Open-Source-DIY-Prototyp für Fitness-Feedback und **kein medizinisches Messgerät**.
