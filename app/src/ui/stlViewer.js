/**
 * Leichtgewichtiger, interaktiver 3D-STL-Viewer (Zero Dependencies, Canvas 2D).
 * Lädt die echten generierten binären STL-Dateien des 3D-Gehäuses:
 *  - emg_case_base.stl
 *  - emg_case_divider.stl
 *  - emg_case_lid.stl
 * Unterstützt Touch- & Maus-Drehung sowie Explosionsansicht!
 */

function parseBinaryStl(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  const triCount = dv.getUint32(80, true);
  const tris = new Array(triCount);
  let offset = 84;
  for (let i = 0; i < triCount; i++) {
    const nx = dv.getFloat32(offset, true);
    const ny = dv.getFloat32(offset + 4, true);
    const nz = dv.getFloat32(offset + 8, true);
    const v0 = [
      dv.getFloat32(offset + 12, true),
      dv.getFloat32(offset + 16, true),
      dv.getFloat32(offset + 20, true),
    ];
    const v1 = [
      dv.getFloat32(offset + 24, true),
      dv.getFloat32(offset + 28, true),
      dv.getFloat32(offset + 32, true),
    ];
    const v2 = [
      dv.getFloat32(offset + 36, true),
      dv.getFloat32(offset + 40, true),
      dv.getFloat32(offset + 44, true),
    ];
    tris[i] = { n: [nx, ny, nz], v: [v0, v1, v2] };
    offset += 50;
  }
  return tris;
}

export class StlCaseViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.parts = [];
    this.rotX = 0.52;
    this.rotZ = 0.62;
    this.explode = 0.72; // 0 = zusammengebaut, 1 = Explosionsansicht
    this.loaded = false;
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;

    this._bindControls();
    window.addEventListener('resize', () => this.render());
  }

  async loadParts() {
    if (this.loaded) return;
    const specs = [
      {
        id: 'base',
        url: './assets/emg_case_base.stl',
        color: [44, 62, 92],
        stroke: 'rgba(148, 163, 184, 0.25)',
        transform: (p) => [p[0] - 33.5, p[1] - 29.5, p[2] - 14],
        explodeZ: 0,
      },
      {
        id: 'divider',
        url: './assets/emg_case_divider.stl',
        color: [16, 168, 120],
        stroke: 'rgba(52, 211, 153, 0.25)',
        transform: (p) => [p[0] - 33.5, p[1] - 29.5, p[2] + 9.5 - 14],
        explodeZ: 20,
      },
      {
        id: 'lid',
        url: './assets/emg_case_lid.stl',
        color: [42, 148, 218],
        stroke: 'rgba(125, 211, 252, 0.25)',
        // Deckel ist für den 3D-Druck um 180° gedreht; für die Montageansicht zurückdrehen
        transform: (p) => [p[0] - 33.5, 59.0 - p[1] - 29.5, 28.5 - p[2] - 14],
        explodeZ: 42,
      },
    ];

    const loadedParts = [];
    for (const spec of specs) {
      try {
        const res = await fetch(spec.url);
        if (!res.ok) continue;
        const buf = await res.arrayBuffer();
        const rawTris = parseBinaryStl(buf);
        const tris = rawTris.map((t) => {
          const v0 = spec.transform(t.v[0]);
          const v1 = spec.transform(t.v[1]);
          const v2 = spec.transform(t.v[2]);
          // Normale neu berechnen (robust nach Rückdrehung)
          const ux = v1[0] - v0[0], uy = v1[1] - v0[1], uz = v1[2] - v0[2];
          const vx = v2[0] - v0[0], vy = v2[1] - v0[1], vz = v2[2] - v0[2];
          let nx = uy * vz - uz * vy;
          let ny = uz * vx - ux * vz;
          let nz = ux * vy - uy * vx;
          const len = Math.hypot(nx, ny, nz) || 1;
          return { v: [v0, v1, v2], n: [nx / len, ny / len, nz / len] };
        });
        loadedParts.push({ ...spec, tris, visible: true });
      } catch (_) {}
    }

    this.parts = loadedParts;
    this.loaded = true;
    this.render();
  }

  setExplode(val) {
    this.explode = Math.max(0, Math.min(1, val));
    this.render();
  }

  setPartVisibility(id, visible) {
    const part = this.parts.find((p) => p.id === id);
    if (part) {
      part.visible = visible;
      this.render();
    }
  }

  _bindControls() {
    const start = (x, y) => {
      this.dragging = true;
      this.lastX = x;
      this.lastY = y;
    };
    const move = (x, y) => {
      if (!this.dragging) return;
      const dx = x - this.lastX;
      const dy = y - this.lastY;
      this.lastX = x;
      this.lastY = y;
      this.rotZ += dx * 0.011;
      this.rotX = Math.max(-0.85, Math.min(1.42, this.rotX + dy * 0.011));
      this.render();
    };
    const end = () => {
      this.dragging = false;
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      start(e.clientX, e.clientY);
    });
    this.canvas.addEventListener('pointermove', (e) => move(e.clientX, e.clientY));
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  render() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    ctx.fillStyle = '#070c17';
    ctx.fillRect(0, 0, w, h);

    if (!this.parts.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Lade 3D-STL-Modell...', w / 2, h / 2);
      return;
    }

    const cz = Math.cos(this.rotZ), sz = Math.sin(this.rotZ);
    const cx = Math.cos(this.rotX), sx = Math.sin(this.rotX);

    const rotatePt = (p, dz) => {
      const x0 = p[0];
      const y0 = p[1];
      const z0 = p[2] + dz;
      // Rotation um Z (Drehteller)
      const x1 = x0 * cz - y0 * sz;
      const y1 = x0 * sz + y0 * cz;
      // Rotation um X (Neigung)
      const y2 = y1 * cx - z0 * sx;
      const z2 = y1 * sx + z0 * cx;
      return [x1, y2, z2];
    };

    const light = [0.45, -0.55, 0.70];
    const scale = Math.min(w, h) * 0.0092;
    const ox = w * 0.5;
    const oy = h * 0.56 + this.explode * 14;
    const dist = 260;

    const drawList = [];

    for (const part of this.parts) {
      if (!part.visible) continue;
      const dz = part.explodeZ * this.explode;
      const [cr, cg, cb] = part.color;

      for (let i = 0; i < part.tris.length; i++) {
        const tri = part.tris[i];
        const p0 = rotatePt(tri.v[0], dz);
        const p1 = rotatePt(tri.v[1], dz);
        const p2 = rotatePt(tri.v[2], dz);

        // Normale im Kameraraum
        const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
        const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;

        // Perspektiv-Projektion: Kamera steht bei (0, -dist, 0) und blickt Richtung +Y
        const f0 = dist / (dist + p0[1]);
        const f1 = dist / (dist + p1[1]);
        const f2 = dist / (dist + p2[1]);
        const sx0 = ox + p0[0] * scale * f0;
        const sy0 = oy - p0[2] * scale * f0;
        const sx1 = ox + p1[0] * scale * f1;
        const sy1 = oy - p1[2] * scale * f1;
        const sx2 = ox + p2[0] * scale * f2;
        const sy2 = oy - p2[2] * scale * f2;

        // Back-face Culling (Vorderseiten haben area2 < 0)
        const area2 = (sx1 - sx0) * (sy2 - sy0) - (sy1 - sy0) * (sx2 - sx0);
        if (area2 >= 0) continue;

        const nLen = Math.hypot(nx, ny, nz) || 1;
        const ndotl = Math.max(0, (nx * light[0] + ny * light[1] + nz * light[2]) / nLen);
        const shade = 0.34 + 0.66 * ndotl;

        drawList.push({
          depth: (p0[1] + p1[1] + p2[1]) / 3,
          pts: [sx0, sy0, sx1, sy1, sx2, sy2],
          fill: `rgb(${Math.round(cr * shade)},${Math.round(cg * shade)},${Math.round(cb * shade)})`,
          stroke: part.stroke,
        });
      }
    }

    // Painter's Algorithm (hinten/+Y nach vorne/-Y)
    drawList.sort((a, b) => b.depth - a.depth);

    for (let i = 0; i < drawList.length; i++) {
      const d = drawList[i];
      ctx.beginPath();
      ctx.moveTo(d.pts[0], d.pts[1]);
      ctx.lineTo(d.pts[2], d.pts[3]);
      ctx.lineTo(d.pts[4], d.pts[5]);
      ctx.closePath();
      ctx.fillStyle = d.fill;
      ctx.fill();
    }

    // Bedienhinweis
    ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('↻ Ziehen zum Drehen (echte STL-Geometrie)', 12, h - 12);
  }
}
