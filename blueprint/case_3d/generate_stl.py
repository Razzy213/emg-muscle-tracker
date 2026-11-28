#!/usr/bin/env python3
"""
Exakter 3D-STL-Generator für das EMG Muscle Tracker Gym-Gehäuse.

Erzeugt 3 garantiert wasserdichte (watertight & manifold) binäre STL-Dateien
ohne externe CAD-Abhängigkeiten über ein exaktes feature-ausgerichtetes
Zellkomplex-Verfahren (0,000 mm Maßabweichung auf allen Wänden & Ausschnitten):
  - emg_case_base.stl     (Unterschale mit Akkufach, Klettband-Schlaufen & Ports)
  - emg_case_divider.stl  (LiPo-Schutzplatte & PCB-Träger für LOLIN32 + AD8232)
  - emg_case_lid.stl      (Deckel mit Klemmrand, LED-Fenstern & Griffrillen,
                           druckfertig flach umgedreht)
"""

import json
import math
import os
import struct
from collections import Counter

# -------------------- Gemeinsame Gehäuseparameter (mm) --------------------
CASE_W = 67.0
CASE_L = 59.0
WALL = 2.5
FLOOR_H = 2.0
LIPO_H = 7.5
DIVIDER_H = 1.5
BASE_H = 26.5
LID_H = 2.0
TOL = 0.25

WING_W = 7.5
WING_L = 30.0
WING_H = 6.0
SLOT_W = 3.5
SLOT_L = 26.0


def rect_in(x, y, z, x0, x1, y0, y1, z0, z1):
    return (x0 < x < x1) and (y0 < y < y1) and (z0 < z < z1)


def build_exact_mesh(xs, ys, zs, solid_fn, flip_y_for_print=False, z_shift=0.0):
    """
    Erzeugt eine exakte, wasserdichte Dreiecksliste aus einem nicht-uniformen
    3D-Koordinatengitter (feature-aligned exact cell complex).
    """
    xs = sorted(set(round(v, 4) for v in xs))
    ys = sorted(set(round(v, 4) for v in ys))
    zs = sorted(set(round(v, 4) for v in zs))

    nx, ny, nz = len(xs) - 1, len(ys) - 1, len(zs) - 1
    grid = [[[False] * nz for _ in range(ny)] for _ in range(nx)]

    for i in range(nx):
        cx = 0.5 * (xs[i] + xs[i + 1])
        for j in range(ny):
            cy = 0.5 * (ys[j] + ys[j + 1])
            for k in range(nz):
                cz = 0.5 * (zs[k] + zs[k + 1])
                grid[i][j][k] = bool(solid_fn(cx, cy, cz))

    def is_solid(i, j, k):
        if 0 <= i < nx and 0 <= j < ny and 0 <= k < nz:
            return grid[i][j][k]
        return False

    tris = []

    def emit_quad(v0, v1, v2, v3):
        # Zwei konsistent orientierte Dreiecke (Rechte-Hand-Regel nach außen)
        tris.append((v0, v1, v2))
        tris.append((v0, v2, v3))

    for i in range(nx):
        x0, x1 = xs[i], xs[i + 1]
        for j in range(ny):
            y0, y1 = ys[j], ys[j + 1]
            for k in range(nz):
                if not grid[i][j][k]:
                    continue
                z0, z1 = zs[k], zs[k + 1]

                # -X face (normal -1, 0, 0)
                if not is_solid(i - 1, j, k):
                    emit_quad((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0))
                # +X face (normal +1, 0, 0)
                if not is_solid(i + 1, j, k):
                    emit_quad((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1))
                # -Y face (normal 0, -1, 0)
                if not is_solid(i, j - 1, k):
                    emit_quad((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1))
                # +Y face (normal 0, +1, 0)
                if not is_solid(i, j + 1, k):
                    emit_quad((x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0))
                # -Z face (normal 0, 0, -1)
                if not is_solid(i, j, k - 1):
                    emit_quad((x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (x1, y0, z0))
                # +Z face (normal 0, 0, +1)
                if not is_solid(i, j, k + 1):
                    emit_quad((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1))

    if flip_y_for_print:
        # 180° um X-Achse drehen (Deckel liegt flach auf Oberseite fuer support-freien Druck)
        transformed = []
        for a, b, c in tris:
            ta = (a[0], CASE_L - a[1], z_shift - a[2])
            tb = (b[0], CASE_L - b[1], z_shift - b[2])
            tc = (c[0], CASE_L - c[1], z_shift - c[2])
            transformed.append((ta, tb, tc))
        tris = transformed
    elif z_shift != 0.0:
        tris = [
            (
                (a[0], a[1], a[2] + z_shift),
                (b[0], b[1], b[2] + z_shift),
                (c[0], c[1], c[2] + z_shift),
            )
            for a, b, c in tris
        ]

    return tris


def validate_mesh(name, tris):
    """Prüft Wasserdichtigkeit (jeder gerichtete Rand hat exakt 1 Gegenrand), Volumen & Box."""
    directed_edges = Counter()
    vol6 = 0.0
    min_pt = [1e9, 1e9, 1e9]
    max_pt = [-1e9, -1e9, -1e9]

    for a, b, c in tris:
        for p in (a, b, c):
            for idx in range(3):
                if p[idx] < min_pt[idx]:
                    min_pt[idx] = p[idx]
                if p[idx] > max_pt[idx]:
                    max_pt[idx] = p[idx]
        # Signed volume * 6
        vol6 += (
            a[0] * (b[1] * c[2] - b[2] * c[1])
            - a[1] * (b[0] * c[2] - b[2] * c[0])
            + a[2] * (b[0] * c[1] - b[1] * c[0])
        )
        directed_edges[(a, b)] += 1
        directed_edges[(b, c)] += 1
        directed_edges[(c, a)] += 1

    open_edges = 0
    for (u, v), cnt in directed_edges.items():
        if directed_edges.get((v, u), 0) != cnt:
            open_edges += 1

    volume_cm3 = (vol6 / 6.0) / 1000.0
    dims = [round(max_pt[i] - min_pt[i], 2) for i in range(3)]
    print(
        f"[OK] {name}: {len(tris)} tris | dims={dims[0]}x{dims[1]}x{dims[2]} mm | "
        f"vol={volume_cm3:.2f} cm3 | open_edges={open_edges}"
    )
    if open_edges != 0 or volume_cm3 <= 0:
        raise RuntimeError(f"Mesh validation failed for {name}: open_edges={open_edges}, vol={volume_cm3}")
    return {
        "triangles": len(tris),
        "dims_mm": dims,
        "volume_cm3": round(volume_cm3, 2),
        "watertight": True,
    }


def write_binary_stl(path, tris, header_text="EMG Muscle Tracker Case"):
    hdr = header_text.encode("ascii")[:80].ljust(80, b"\x00")
    with open(path, "wb") as f:
        f.write(hdr)
        f.write(struct.pack("<I", len(tris)))
        for a, b, c in tris:
            ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
            vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
            nx = uy * vz - uz * vy
            ny = uz * vx - ux * vz
            nz = ux * vy - uy * vx
            ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            f.write(
                struct.pack(
                    "<12fH",
                    nx / ln, ny / ln, nz / ln,
                    a[0], a[1], a[2],
                    b[0], b[1], b[2],
                    c[0], c[1], c[2],
                    0,
                )
            )


def generate_base():
    wy0, wy1 = (CASE_L - WING_L) / 2, (CASE_L + WING_L) / 2
    sy0, sy1 = (CASE_L - SLOT_L) / 2, (CASE_L + SLOT_L) / 2

    xs = [
        -WING_W, -WING_W + 2.0, -WING_W + 2.0 + SLOT_W, 0.0,
        WALL, WALL + 2.0, 16.5, 29.5, 44.0, 58.0,
        CASE_W - WALL - 2.0, CASE_W - WALL, CASE_W,
        CASE_W + WING_W - 2.0 - SLOT_W, CASE_W + WING_W - 2.0, CASE_W + WING_W,
    ]
    ys = [
        0.0, WALL, WALL + 2.0, 7.5, 14.5, wy0, sy0, sy1, wy1,
        CASE_L - WALL - 2.0, CASE_L - WALL, CASE_L,
    ]
    zs = [0.0, FLOOR_H, WING_H, FLOOR_H + LIPO_H, 14.0, 17.5, 18.0, 19.0, BASE_H]

    def solid(x, y, z):
        in_body = rect_in(x, y, z, 0, CASE_W, 0, CASE_L, 0, BASE_H)
        in_lw = rect_in(x, y, z, -WING_W, 0, wy0, wy1, 0, WING_H)
        in_rw = rect_in(x, y, z, CASE_W, CASE_W + WING_W, wy0, wy1, 0, WING_H)
        if not (in_body or in_lw or in_rw):
            return False

        # Oberer Elektronik-Innenraum
        if rect_in(x, y, z, WALL, CASE_W - WALL, WALL, CASE_L - WALL, FLOOR_H + LIPO_H, BASE_H + 1):
            return False
        # Unteres LiPo-Akkufach (2 mm Auflagekante rundum)
        if rect_in(x, y, z, WALL + 2.0, CASE_W - WALL - 2.0, WALL + 2.0, CASE_L - WALL - 2.0, FLOOR_H, FLOOR_H + LIPO_H + 1):
            return False
        # Armband-Schlitze links & rechts
        if rect_in(x, y, z, -WING_W + 2.0, -WING_W + 2.0 + SLOT_W, sy0, sy1, -1, WING_H + 1):
            return False
        if rect_in(x, y, z, CASE_W + WING_W - 2.0 - SLOT_W, CASE_W + WING_W - 2.0, sy0, sy1, -1, WING_H + 1):
            return False
        # Micro-USB Ausschnitt (Vorderwand Y = 0)
        if rect_in(x, y, z, 16.5, 29.5, -1, WALL + 0.5, 17.5, BASE_H + 1):
            return False
        # 3.5 mm Klinke Ausschnitt (Rückwand Y = CASE_L)
        if rect_in(x, y, z, 44.0, 58.0, CASE_L - WALL - 0.5, CASE_L + 1, 18.0, BASE_H + 1):
            return False
        # Schiebeschalter SS-12D00G3 Ausschnitt (rechte Wand X = CASE_W)
        if rect_in(x, y, z, CASE_W - WALL - 0.5, CASE_W + 1, 7.5, 14.5, 14.0, 19.0):
            return False
        return True

    return build_exact_mesh(xs, ys, zs, solid)


def generate_divider():
    px0, px1 = WALL + TOL, CASE_W - WALL - TOL
    py0, py1 = WALL + TOL, CASE_L - WALL - TOL

    xs = [px0, 4.5, 5.0, 6.7, 17.0, 28.3, 30.5, 33.5, 35.7, 59.9, 62.1, px1]
    ys = [py0, 4.5, 12.5, 13.5, 17.7, 19.5, 52.5, 53.1, 54.9, 55.5, py1]
    zs = [0.0, DIVIDER_H, DIVIDER_H + 6.5, DIVIDER_H + 8.2]

    def solid(x, y, z):
        # Grundplatte (LiPo-Schutzplatte)
        in_plate = rect_in(x, y, z, px0, px1, py0, py1, 0.0, DIVIDER_H)
        # Kabeldurchführung in der Grundplatte
        if in_plate and rect_in(x, y, z, 5.0, 17.0, 4.5, 12.5, -1, DIVIDER_H + 1):
            return False
        if in_plate:
            return True

        # LOLIN32 Lite Auflageschienen & Anschlag
        if rect_in(x, y, z, 4.5, 6.7, 13.5, 52.5, DIVIDER_H, DIVIDER_H + 6.5):
            return True
        if rect_in(x, y, z, 28.3, 30.5, 13.5, 52.5, DIVIDER_H, DIVIDER_H + 6.5):
            return True
        if rect_in(x, y, z, 4.5, 30.5, 53.1, 54.9, DIVIDER_H, DIVIDER_H + 8.2):
            return True

        # AD8232 Auflageschienen & Trennsteg
        if rect_in(x, y, z, 33.5, 35.7, 19.5, 55.5, DIVIDER_H, DIVIDER_H + 6.5):
            return True
        if rect_in(x, y, z, 59.9, 62.1, 19.5, 55.5, DIVIDER_H, DIVIDER_H + 6.5):
            return True
        if rect_in(x, y, z, 33.5, 62.1, 17.7, 19.5, DIVIDER_H, DIVIDER_H + 8.2):
            return True
        return False

    return build_exact_mesh(xs, ys, zs, solid)


def generate_lid():
    lip_h = 2.0
    lip_t = 1.8
    lx0, lx1 = WALL + TOL, CASE_W - WALL - TOL
    ly0, ly1 = WALL + TOL, CASE_L - WALL - TOL

    xs = [
        0.0, lx0, lx0 + lip_t, 10.0, 16.0, 20.0, 25.0, 30.0,
        39.0, 43.5, 44.0, 57.0, 58.5, lx1 - lip_t, lx1, CASE_W,
    ]
    ys = [
        0.0, ly0, ly0 + lip_t, 10.0, 12.0, 14.5, 16.5, 19.0, 21.0,
        36.0, 41.0, 44.0, 49.0, ly1 - lip_t, ly1, CASE_L,
    ]
    zs = [-lip_h, 0.0, LID_H - 0.6, LID_H]

    def solid(x, y, z):
        # LED-Fenster 1 (LOLIN32 Lite GPIO22) & 2 (AD8232)
        if rect_in(x, y, z, 20.0, 25.0, 36.0, 41.0, -lip_h - 1, LID_H + 1):
            return False
        if rect_in(x, y, z, 39.0, 44.0, 44.0, 49.0, -lip_h - 1, LID_H + 1):
            return False

        # Äußere Deckelplatte (Z = 0 .. LID_H)
        if rect_in(x, y, z, 0.0, CASE_W, 0.0, CASE_L, 0.0, LID_H):
            # Zier-/Griffrillen (0.6 mm tief)
            for gy0 in (10.0, 14.5, 19.0):
                if rect_in(x, y, z, 10.0, 57.0, gy0, gy0 + 2.0, LID_H - 0.6, LID_H + 0.5):
                    return False
            return True

        # Innerer Klemmrand (Z = -lip_h .. 0)
        in_lip_outer = rect_in(x, y, z, lx0, lx1, ly0, ly1, -lip_h, 0.0)
        in_lip_inner = rect_in(x, y, z, lx0 + lip_t, lx1 - lip_t, ly0 + lip_t, ly1 - lip_t, -lip_h - 1, 0.5)
        if in_lip_outer and not in_lip_inner:
            # Freischnitt über Micro-USB & 3.5 mm Klinke
            if rect_in(x, y, z, 16.0, 30.0, 0.0, ly0 + lip_t + 0.5, -lip_h - 1, 0.5):
                return False
            if rect_in(x, y, z, 43.5, 58.5, ly1 - lip_t - 0.5, CASE_L, -lip_h - 1, 0.5):
                return False
            return True

        return False

    # Für den 3D-Druck um 180° gedreht (flache Deckelseite liegt auf Z=0 -> kein Support!)
    return build_exact_mesh(xs, ys, zs, solid, flip_y_for_print=True, z_shift=LID_H)


def main():
    out_dir = os.path.dirname(os.path.abspath(__file__))
    summary = {}

    parts = [
        ("emg_case_base.stl", generate_base(), "EMG Tracker Base Shell (67x59x26.5mm)"),
        ("emg_case_divider.stl", generate_divider(), "EMG Tracker LiPo Protective Divider & PCB Tray"),
        ("emg_case_lid.stl", generate_lid(), "EMG Tracker Snap Lid with LED Windows (Print Flat)"),
    ]

    for fname, tris, hdr in parts:
        stats = validate_mesh(fname, tris)
        write_binary_stl(os.path.join(out_dir, fname), tris, hdr)
        summary[fname] = stats

    with open(os.path.join(out_dir, "print_specs.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    print("Alle 3 druckfertigen STL-Dateien erfolgreich erstellt und validiert!")


if __name__ == "__main__":
    main()
