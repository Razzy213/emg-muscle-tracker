# ESP32 Firmware flashen (Wemos LOLIN32 Lite)

Diese Anleitung führt dich Schritt für Schritt durch das Hochladen der Firmware [emg_tracker_esp32.ino](./emg_tracker_esp32/emg_tracker_esp32.ino) auf dein **LOLIN32 Lite** Board.

## 1. Voraussetzungen
- **Arduino IDE 2** (kostenlos von `arduino.cc`)
- **Micro-USB-Datenkabel** (kein reines Ladekabel!)
- Falls kein COM-Port erscheint: **CH340 USB-Treiber** installieren (auf deinem LOLIN32 Lite sitzt ein CH340-USB-Chip).

## 2. ESP32-Board-Paket in Arduino IDE einrichten
1. Öffne **Arduino IDE 2** → **Datei → Einstellungen** (Mac: **Arduino IDE → Settings**).
2. Trage unter **Zusätzliche Boardverwalter-URLs** ein:
   ```
   https://espressif.github.io/arduino-esp32/package_esp32_index.json
   ```
3. Öffne links den **Boardverwalter** (Platinen-Symbol), suche nach **`esp32`** und installiere **„esp32 by Espressif Systems“**.
   *(Extra-Bibliotheken werden NICHT benötigt — BLE ist bereits im ESP32-Paket enthalten!)*

## 3. Board & Port auswählen
1. Verbinde den LOLIN32 Lite per Micro-USB-Datenkabel mit dem PC/Mac **(ohne Elektroden am Körper!)**.
2. Wähle unter **Werkzeuge → Board → esp32**:
   - **`WEMOS LOLIN32 Lite`**
3. Wähle unter **Werkzeuge → Port** den neuen COM-Port (Windows z. B. `COM4`, Mac z. B. `/dev/cu.usbserial-...` oder `/dev/cu.wchusbserial...`).
4. Upload Speed: **`921600`** (falls Upload fehlschlägt, auf `115200` reduzieren).

## 4. Hochladen & Schnelltest
1. Öffne [emg_tracker_esp32.ino](./emg_tracker_esp32/emg_tracker_esp32.ino) in Arduino IDE 2.
2. Klicke auf **Hochladen (→)**.
   *(Falls der Upload bei „Connecting...“ hängt: kurz den kleinen `RST`-Knopf neben der USB-Buchse drücken.)*
3. Öffne **Werkzeuge → Serieller Plotter** und stelle unten rechts **`115200 baud`** ein.
   - Du siehst sofort 3 Kurven: `Raw` (~1900–2048 Grundlinie), `Env` (saubere RMS-Hüllkurve nahe 0 in Ruhe!) und `Peak`.
4. **LED-Signale auf dem LOLIN32 Lite (GPIO22):**
   - **Ruhiges Blinken (alle 1,5 s):** Wartet auf Bluetooth-Verbindung (`EMG-Muscle-Tracker`)
   - **Dauerhaft AN:** Verbunden mit deiner Handy-App!
   - **Schnelles Doppelblinken:** Warnung — eine Elektrode hat sich gelöst (`LO+` oder `LO-` HIGH)!

## 5. Sicherheitsregel vor dem ersten Gym-Test
- **USB-Kabel ABZIEHEN**, auf **1S LiPo-Akku** umschalten, dann erst Elektroden auf die Haut kleben und in der Handy-App auf **„BLE verbinden“** tippen!
