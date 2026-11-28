// ============================================================================
//  EMG Muscle Tracker — Kompaktes 3D-Druck-Gehäuse (Gym-Edition)
// ============================================================================
//  Passend für:
//    - Wemos LOLIN32 Lite (49.0 x 25.4 mm)
//    - AD8232 Heart Monitor Breakout (35.6 x 28.0 mm)
//    - 1S LiPo 3.7V 500–800 mAh (503035 / 603040, max. 58 x 50 x 7.5 mm)
//    - Mini-Schiebeschalter SS-12D00G3
//    - 25 mm elastisches Klettband-Armband
//
//  Druckempfehlung (OHNE Stützstrukturen / Support-Free!):
//    - Material: PETG (schweiß-/wärmebeständig) oder PLA+
//    - Schichthöhe: 0.2 mm | Wandlinien: 3 | Infill: 20%
//    - Alle 3 Teile flach auf das Druckbett legen (Deckel umgedreht).
// ============================================================================

part = "all"; // "base", "divider", "lid", oder "all" (Explosionsansicht)

// -------------------- Hauptmaße (alle in mm) --------------------
case_w      = 67.0;  // X-Außenbreite
case_l      = 59.0;  // Y-Außenlänge
wall        = 2.5;   // Wandstärke
floor_h     = 2.0;   // Bodenstärke
lipo_h      = 7.5;   // Höhe Akkufach (Z = 2.0 .. 9.5)
divider_h   = 1.5;   // Schutz-Trennplatte über dem LiPo (Z = 9.5 .. 11.0)
base_h      = 26.5;  // Gesamthöhe Unterschale
lid_h       = 2.0;   // Deckelstärke (Gesamthöhe zusammengebaut = 28.5 mm)
tol         = 0.25;  // Drucktoleranz für passgenaues Einlegen

// Armband-Schlaufen (für 25 mm Klettband)
wing_w      = 7.5;
wing_l      = 30.0;
wing_h      = 6.0;
slot_w      = 3.5;
slot_l      = 26.0;

// -------------------- 1. UNTERSCHALE (BASE) --------------------
module case_base() {
    difference() {
        union() {
            // Hauptkörper
            cube([case_w, case_l, base_h]);

            // Linke & rechte Armband-Schlaufen (bündig am Boden -> kein Support!)
            translate([-wing_w, (case_l - wing_l)/2, 0])
                cube([wing_w, wing_l, wing_h]);
            translate([case_w, (case_l - wing_l)/2, 0])
                cube([wing_w, wing_l, wing_h]);
        }

        // Oberer Elektronik-Innenraum (ab Z = floor_h + lipo_h = 9.5 mm)
        translate([wall, wall, floor_h + lipo_h])
            cube([case_w - 2*wall, case_l - 2*wall, base_h]);

        // Unteres LiPo-Akkufach (2 mm schmaler rundum -> erzeugt umlaufende Auflagekante!)
        translate([wall + 2.0, wall + 2.0, floor_h])
            cube([case_w - 2*(wall + 2.0), case_l - 2*(wall + 2.0), lipo_h + 1.0]);

        // Klettband-Schlitze (26 x 3.5 mm) links & rechts
        translate([-wing_w + 2.0, (case_l - slot_l)/2, -1])
            cube([slot_w, slot_l, wing_h + 2]);
        translate([case_w + wing_w - 2.0 - slot_w, (case_l - slot_l)/2, -1])
            cube([slot_w, slot_l, wing_h + 2]);

        // Micro-USB Ausschnitt (Vorderseite Y = 0, ausgerichtet auf LOLIN32 Lite)
        translate([16.5, -1, 17.5])
            cube([13.0, wall + 2, base_h]);

        // 3.5 mm Klinkenbuchsen-Ausschnitt (Rückseite Y = case_l, ausgerichtet auf AD8232)
        translate([44.0, case_l - wall - 1, 18.0])
            cube([14.0, wall + 2, base_h]);

        // Schiebeschalter SS-12D00G3 Ausschnitt (rechte Seitenwand X = case_w)
        translate([case_w - wall - 1, 7.5, 14.0])
            cube([wall + 2, 7.0, 5.0]);
    }
}

// -------------------- 2. LIPO-SCHUTZPLATTE & PCB-TRÄGER (DIVIDER) --------------------
module case_divider() {
    plate_x = wall + tol;
    plate_y = wall + tol;
    plate_w = case_w - 2*(wall + tol);
    plate_l = case_l - 2*(wall + tol);

    difference() {
        union() {
            // Geschlossene Schutzplatte über dem LiPo-Akku (verhindert Pin-Durchstich!)
            translate([plate_x, plate_y, 0])
                cube([plate_w, plate_l, divider_h]);

            // LOLIN32 Lite Auflageschienen (Z = 1.5 .. 8.0 mm => 6.5 mm Pin-Freiraum!)
            // Board sitzt bei X = 4.5 .. 30.5, Y = 3.5 .. 53.1
            translate([4.5, 13.5, divider_h])  cube([2.2, 39.0, 6.5]);
            translate([28.3, 13.5, divider_h]) cube([2.2, 39.0, 6.5]);
            // Anschlagkante hinten (hält LOLIN32 Lite sicher in Position)
            translate([4.5, 53.1, divider_h])  cube([26.0, 1.8, 8.2]);

            // AD8232 Auflageschienen (Board sitzt bei X = 33.5 .. 62.1, Y = 19.5 .. 55.7)
            translate([33.5, 19.5, divider_h]) cube([2.2, 36.0, 6.5]);
            translate([59.9, 19.5, divider_h]) cube([2.2, 36.0, 6.5]);
            // Trenn- & Anschlagsteg zwischen Schalterfach und AD8232
            translate([33.5, 17.7, divider_h]) cube([28.6, 1.8, 8.2]);
        }

        // Kabeldurchführung vom LiPo-Fach hoch zum JST-PH-Stecker (X = 5..17, Y = 4.5..12.5)
        translate([5.0, 4.5, -1])
            cube([12.0, 8.0, divider_h + 2]);
    }
}

// -------------------- 3. DECKEL MIT LED-FENSTERN (LID) --------------------
module case_lid() {
    lip_h = 2.0;
    lip_t = 1.8;

    difference() {
        union() {
            // Äußere Deckelplatte
            cube([case_w, case_l, lid_h]);

            // Umlaufender Zentrier- & Klemmrand (greift sauber in die Unterschale)
            translate([wall + tol, wall + tol, -lip_h])
                difference() {
                    cube([case_w - 2*(wall + tol), case_l - 2*(wall + tol), lip_h]);
                    translate([lip_t, lip_t, -0.5])
                        cube([case_w - 2*(wall + tol + lip_t), case_l - 2*(wall + tol + lip_t), lip_h + 1]);
                }
        }

        // Freischnitt im Klemmrand über Micro-USB & 3.5-mm-Klinke (Kollisionsschutz)
        translate([16.0, 0, -lip_h - 0.5])
            cube([14.0, wall + tol + lip_t + 1, lip_h + 0.6]);
        translate([43.5, case_l - wall - tol - lip_t - 1, -lip_h - 0.5])
            cube([15.0, wall + tol + lip_t + 2, lip_h + 0.6]);

        // Status-LED-Fenster 1 (LOLIN32 Lite BLE-LED GPIO22)
        translate([20.0, 36.0, -3])
            cube([5.0, 5.0, lid_h + 5]);

        // Status-LED-Fenster 2 (AD8232 Herz-/Power-LED)
        translate([39.0, 44.0, -3])
            cube([5.0, 5.0, lid_h + 5]);

        // Zier- & Griff-Rillen (0.6 mm tief auf der Oberseite)
        for (i = [0:2]) {
            translate([10.0, 10.0 + i * 4.5, lid_h - 0.6])
                cube([47.0, 2.0, 1.0]);
        }
    }
}

// -------------------- Render-Auswahl --------------------
if (part == "base") {
    case_base();
} else if (part == "divider") {
    case_divider();
} else if (part == "lid") {
    // Für direkten 3D-Druck flach auf dem Rücken liegend drehen:
    translate([0, case_l, lid_h]) rotate([180, 0, 0]) case_lid();
} else {
    // Explosionsansicht aller 3 Teile
    color("#1e293b") case_base();
    translate([0, 0, 36]) color("#10b981") case_divider();
    translate([0, 0, 60]) color("#38bdf8") case_lid();
}
