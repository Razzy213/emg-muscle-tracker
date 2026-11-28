# Hardware-, Verdrahtungs- & 3D-Gehäuse-Blueprint

> **Projekt:** Tragbarer 1-Kanal EMG-Muskeltracker (KOL-Projekt — Octavian)  
> **Architektur:** Kompakter Aufbau **ohne Breadboard** für den mobilen Einsatz im Gym mit Bluetooth Low Energy (BLE) und 1S LiPo-Akku.

![Schaltplan und Verdrahtung](./wiring_diagram.svg)

---

## 1. Stückliste (BOM — Bill of Materials)

### Bereits vorhanden (Etappe 1)
| Bauteil | Exaktes Modell / Spezifikation | Status |
|---|---|---|
| Mikrocontroller | **Wemos LOLIN32 Lite** (ESP32, BLE + Wi-Fi, integrierter TP4054 LiPo-Laderegler + JST-PH 2,0 mm Buchse) | ✅ Vorhanden |
| Bio-Potenzial-Sensor | **AD8232 Heart Monitor** (rotes Breakout-Board, 3,3 V, 3,5-mm-Klinke) | ✅ Vorhanden |
| Elektrodenkabel | 3-adriges 3,5-mm-TRS-Kabel mit Druckknöpfen (Rot / Gelb / Grün) | ✅ Vorhanden |
| Klebe-Elektroden | **TIGA-MED** EKG-Einmalelektroden (Ag/AgCl, 43 mm, 2× 50 Stk.) | ✅ Vorhanden |
| Verbindungskabel | Jumper-Kabel (besser: kurze 26 AWG Silikonlitzen für den Endeinbau) | ✅ Vorhanden |

### Noch zu bestellen (Phase 2 — ca. 12–22 € gesamt)
| Bauteil | Empfohlene Spezifikation | Richtpreis | Warum genau das? |
|---|---|---|---|
| **1S LiPo-Akku** | **3,7 V, 500–800 mAh**, Bauform **503035** (5×30×35 mm) oder **603040** (6×30×40 mm), **mit integrierter PCM-Schutzschaltung** & JST-PH 2,0 mm Stecker | ca. 6–9 € | Passt exakt ins geschützte Akkufach (max. 52×36×8 mm); reicht für **6–10 Stunden** Gym-Betrieb! |
| **Ein/Aus-Schiebeschalter** | **SS-12D00G3** (Mini-SPDT Schiebeschalter, 3 Pins, 8,6×4,4 mm Gehäuse) | ca. 0,50–2 € (Pack) | Trennt den LiPo komplett, damit der ESP32 in der Sporttasche nicht leerläuft. |
| **3D-Druck-Gehäuse** | PLA+ oder **PETG** (empfohlen wegen Schweiß-/Wärmebeständigkeit), 0,2 mm Schichthöhe, 20 % Infill | ca. 3–8 € (Schule/Druckservice) | Dateien liegen fertig in `blueprint/case_3d/` (`.stl` & `.scad`). |
| **Klettband-Armband** | **25 mm breites elastisches Klettband** (ca. 35–45 cm lang) | ca. 2–4 € | Passt durch die seitlichen 26×3,5 mm Schlitze für Bizeps, Unterarm oder Oberschenkel. |
| **Befestigung (optional)** | 4× **M2,5 × 8 mm** Blech- oder Maschinenschrauben (oder einfach einrasten + dünnes doppelseitiges Tape) | ca. 1 € | Hält Deckel & Boden im Gym bombensicher zusammen. |

---

## 2. Exakte Pin-zu-Pin-Verdrahtung

| Kabel-Farbe | LOLIN32 Lite Pin | AD8232 / Power Pin | Funktion & Hinweis |
|---|---|---|---|
| **Rot** | `3V` | `3.3v` | 3,3-V-Versorgung für das AD8232-Board |
| **Schwarz** | `G` | `GND` | Gemeinsame Masse |
| **Gelb** | `34` (`GPIO34`) | `OUTPUT` | Analoger EMG-Ausgang → **ADC1_CH6** (funktioniert störungsfrei parallel zu BLE!) |
| **Cyan** *(empfohlen)* | `32` (`GPIO32`) | `LO+` | Lead-Off-Erkennung: App warnt sofort, wenn ein Pad abfällt |
| **Lila** *(empfohlen)* | `33` (`GPIO33`) | `LO-` | Lead-Off-Erkennung (zweite Elektrode) |
| *(offen lassen)* | — | `SDN` | Shutdown hat einen internen Pull-Up → offen = immer aktiv |
| **Akku Rot (+)** | `JST-PH (+)` *(außen bei `G`)* | über **SS-12D00G3** an `LiPo +` | Ein/Aus-Schalter in die **rote Plusleitung** einlöten |
| **Akku Schwarz (-)** | `JST-PH (-)` *(innen bei `RST`)* | direkt an `LiPo -` | Masseleitung des Akkus |

> [!TIP]
> **Warum 3 Kabel schon reichen, aber 5 Kabel besser sind:**  
> Unsere ESP32-Firmware aktiviert `INPUT_PULLDOWN` auf `GPIO32` und `GPIO33`. Wenn du zunächst nur deine 3 bisherigen Kabel (`3V`, `G`, `34`) nutzt, gibt es **keine Fehlalarme**. Sobald du `LO+` und `LO-` ergänzt, bekommst du die automatische **„Elektrode ab!“**-Warnung im Gym!

---

## 3. KRITISCHE Hardware- & Sicherheits-Checkliste

### ⚠️ 1. JST-PH 2,0 mm LiPo-Polarität (vor dem ersten Anstecken prüfen!)
Auf dem Foto deines **Wemos LOLIN32 Lite** ist der Platinenaufdruck eindeutig sichtbar:
- **Pin außen (näher an Pin `G`):** **`+` (Rot)**
- **Pin innen (näher am `RST`-Taster / USB):** **`-` (Schwarz)**

Viele günstige LiPo-Akkus von Amazon/AliExpress haben genau die **umgekehrte** Polung im JST-Stecker!  
**So korrigierst du es in 30 Sekunden (ohne Löten):** Mit einer Nadel die kleinen weißen Plastiklaschen am JST-Stecker leicht anheben, roten und schwarzen Metallkontakt vorsichtig herausziehen und richtig herum wieder einrasten lassen.

### ⚠️ 2. Elektrische Sicherheit am Körper
- **Körpermessungen IMMER NUR im reinen LiPo-Akkubetrieb!**
- **NIEMALS** Elektroden auf der Haut tragen, während der ESP32 per Micro-USB an einem PC, Laptop-Netzteil oder USB-Ladegerät hängt!
- Zum **Aufladen des LiPos** das Gerät immer abnehmen, Schiebeschalter auf **EIN** (damit der integrierte TP4054-Laderegler des LOLIN32 Lite den Akku laden kann) und erst nach dem Abziehen des USB-Kabels wieder anlegen.

### 🧹 3. Lötstellen-Pflege (Wichtiger Hinweis zu deinem Foto 3)
Auf Foto 3 war **CFH FM 344** Lötwasser sichtbar. Dieses Flussmittel enthält **Zinkchlorid** (säurehaltig, für Metall/Blech gedacht, nicht für Platinen). Falls davon etwas auf den ESP32 oder den AD8232 gelangt ist:
- Reinige die Lötstellen im stromlosen Zustand vorsichtig mit **Isopropanol (70–99 %)** und einer alten weichen Zahnbürste und lass alles komplett trocknen. So verhinderst du schleichende Korrosion oder Kriechströme!

---

## 4. Kompakter Zusammenbau (ohne Breadboard)

1. **Header kürzen oder direkt anlöten:**  
   Für die kompakte Bauhöhe von nur **24 mm** steckst du entweder superkurze Female-to-Female-Jumper mit leicht abgewinkelten Steckern (oder lötest 5 flexible Silikonkabel direkt von unten an die Header-Pins und isolierst sie mit Schrumpfschlauch).
2. **Schutzplatte über dem Akku (`emg_case_divider.stl`):**  
   Der 1S LiPo liegt flach im **unteren Akkufach**. Darüber wird die **1,2 mm starke Trennplatte** eingelegt. Erst *darüber* sitzen LOLIN32 Lite und AD8232 auf ihren Abstandshaltern. So kann **kein einziger Lötpin** die empfindliche Alu-Folie des LiPo-Akkus berühren oder beschädigen!
3. **Antennen-Position:**  
   Die goldene Zickzack-Antenne des LOLIN32 Lite zeigt im Gehäuse zur freien Kunststoffwand (weg vom LiPo-Akku), sodass Bluetooth Low Energy im Gym stabil über **5–10 Meter** funktioniert.
4. **Klinken- & USB-Ausschnitte:**  
   - **3,5-mm-Klinke** des AD8232 schaut sauber aus der **oberen Stirnseite** (Kabel läuft direkt zum Muskel).  
   - **Micro-USB** des LOLIN32 Lite liegt zugänglich an der **unteren Stirnseite**.  
   - **Schiebeschalter** sitzt griffig an der **rechten Seitenwand**.

---

## 5. Fachlicher Hintergrund für deine KOL-Arbeit (AD8232: EKG vs. EMG)

Ein super Punkt für deine **Fachlichen Grundlagen** und **Fehlerbetrachtung** in der KOL:
- **EKG-Frequenzbereich (Herz):** ca. `0,5 – 40 Hz` (Amplitude ca. `0,5 – 2 mV`)
- **Oberflächen-EMG-Frequenzbereich (Muskel):** ca. `20 – 500 Hz`, Schwerpunkt bei `50 – 150 Hz` (Amplitude ca. `0,05 – 5 mV`)
- **Warum funktioniert der AD8232 trotzdem erstaunlich gut?**  
  Der AD8232 nutzt einen hochwertigen Instrumentenverstärker (Verstärkung ≈ `100×` im Frontend, insgesamt ca. `1100×` inkl. Bandpass) und eine Right-Leg-Drive-(RLD)-Referenzschaltung gegen Störungen. Obwohl der analoge Tiefpass des Standard-Breakouts bei ca. `40 Hz` abflacht, gelangt der niederfrequente Anteil der Muskelaktivität (`15 – 45 Hz`) sowie gedämpfte Oberwellen klar bis zum ESP32-ADC.
- **Was leistet unsere digitale Signalverarbeitung (500 Hz DSP)?**  
  1. **15-Hz-Hochpass (2. Ordnung Butterworth):** Eliminiert die `1,65 V` Grundlinie und langsame Kabel-/Bewegungsartefakte.  
  2. **50-Hz-Notch-Filter:** Entfernt das europäische Stromnetz-Brummen um `-180 dB`.  
  3. **Gleitender RMS (100 ms Fenster) + EMA-Glättung:** Wandelt das bipolare Wechselspannungssignal in eine glatte, nicht-negative Kraft-Hüllkurve um — statt dass sich Plus- und Minus-Spitzen beim Mittelwert gegenseitig auslöschen!
- **Ehrliche Abgrenzung (für die KOL-Diskussion):**  
  Da der AD8232 Frequenzen über ~40–60 Hz stark dämpft, eignet er sich ideal zur **relativen Aktivierungsmessung (%MVC), Wiederholungszählung und Last-/Ermüdungstrends (H1–H3)**, ersetzt aber kein medizinisches Diagnose-EMG (und verhindert Verletzungen nur indirekt über besseres Technik-/Tempo-Feedback).
