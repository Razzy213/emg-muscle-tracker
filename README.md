# 💪 EMG Muscle Tracker — Tragbarer ESP32-Muskeltracker (KOL-Projekt)

Ein selbstgebauter, kompakter **1-Kanal-EMG-Muskeltracker** für das Gym-Training auf Basis eines **Wemos LOLIN32 Lite (ESP32)**, eines **AD8232 Bio-Potenzial-Moduls**, eines **1S LiPo-Akkus** und eines **3D-gedruckten Armband-Gehäuses** — gesteuert über eine drahtlose **Handy-App (PWA mit Web Bluetooth)**.

---

## Projektstruktur

| Ordner / Datei | Inhalt |
|---|---|
| [`firmware/emg_tracker_esp32/`](./firmware/emg_tracker_esp32/emg_tracker_esp32.ino) | **ESP32-Firmware** (500 Hz DSP: 15 Hz Hochpass, 50 Hz Netz-Notch, 100 ms RMS-Hüllkurve, BLE-Streaming & Lead-Off-Erkennung) + [Flash-Anleitung](./firmware/README_FLASHING.md) |
| [`blueprint/BLUEPRINT.md`](./blueprint/BLUEPRINT.md) | **Kompletter Hardware- & Teile-Blueprint**, Pin-Tabelle, JST-PH LiPo-Polaritätswarnung, Sicherheits-Checkliste & KOL-Grundlagen |
| [`blueprint/wiring_diagram.svg`](./blueprint/wiring_diagram.svg) | **Schaltplan & Verdrahtungs-Blueprint** (kompakter Aufbau ohne Breadboard) |
| [`blueprint/case_blueprint.svg`](./blueprint/case_blueprint.svg) | **Technische 3D-Gehäuse-Zeichnung** (Draufsicht, Querschnitt, Druckparameter) |
| [`blueprint/case_3d/`](./blueprint/case_3d/) | **Parametrisches OpenSCAD-Modell** ([`emg_case.scad`](./blueprint/case_3d/emg_case.scad)) + **3 druckfertige, wasserdichte `.stl`-Dateien** (`base`, `divider`, `lid`) |
| [`app/`](./app/) | **Mobile Gym-Tracker-PWA** (Web Bluetooth BLE, USB Serial, Demo-Modus, 60fps Live-Graph, Rep-Counter, SENIAM-Elektroden-Atlas, KOL-Labor H1–H3 + CSV-Export, 3D-STL-Viewer) |
| [`Erste Etape/`](./Erste%20Etape/) | Ursprünglicher Projektbericht, Fotos, Gesprächsprotokoll & erster Python-Prototyp |

---

## Schnellstart — Handy-App lokal starten

```bash
cd app
npm install
npm run dev
```

Für **Web Bluetooth (BLE) auf dem Samsung Galaxy S23 Ultra (Chrome)** benötigt der Browser eine **HTTPS-Verbindung** (oder `localhost`):
- Über **GitHub Pages** (`Settings → Pages → Source: GitHub Actions`) wird die App automatisch unter `https://razzy213.github.io/emg-muscle-tracker/` bereitgestellt und kann in Chrome über **„Zum Startbildschirm hinzufügen“** wie eine native App installiert werden!

---

## ⚠️ Wichtiger Sicherheitshinweis

- **Körpermessungen mit Klebe-Elektroden IMMER ausschließlich im reinen LiPo-Akkubetrieb durchführen!**
- **Niemals** Elektroden tragen, während der ESP32 per Micro-USB am PC oder Ladegerät angeschlossen ist.
- Vor dem ersten Anstecken des 1S LiPo-Akkus unbedingt die **JST-PH 2,0 mm Polarität** am LOLIN32 Lite prüfen (`+` außen bei `G`, `-` innen bei `RST`).
- Dieses Projekt ist ein schulisches Experimentalgerät (KOL) und kein medizinisches Messgerät.
