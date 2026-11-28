/**
 * 60fps High-DPI Live EMG-Oszilloskop (HTML5 Canvas).
 * Zeichnet:
 *  - Geglättete EMG-Hüllkurve (%MVC) mit Neon-Gradient
 *  - Optionales Rohsignal (AC-Overlay) zur Demonstration der DSP-Filterung
 *  - Schwellenwert-Linie (Threshold) & Hysterese-Rücksetzzone
 *  - Peak-Markierungen direkt auf gezählten Wiederholungen
 */

export class LiveEmgGraph {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.capacity = 260; // ~5,2 Sekunden bei 50 Hz
    this.points = [];    // { pct, rawNorm, leadOff, repMarker }
    this.thresholdPct = 50;
    this.hysteresisFactor = 0.65;
    this.showRawOverlay = false;

    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = rect.width;
    this.h = rect.height;
    this.render();
  }

  resizeIfNeeded() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 0 && (Math.abs(rect.width - (this.w || 0)) > 2 || Math.abs(rect.height - (this.h || 0)) > 2)) {
      this._resize();
    }
  }

  setThreshold(pct) {
    this.thresholdPct = pct;
  }

  setShowRaw(show) {
    this.showRawOverlay = show;
  }

  clear() {
    this.points = [];
    this.render();
  }

  pushPoint({ pctMvc, rawAdc, leadOff, repCompleted }) {
    // Rohsignal (0..4095) auf 0..100 skalieren für optionales Overlay
    const rawNorm = Math.max(0, Math.min(100, (rawAdc / 4095) * 100));
    this.points.push({
      pct: Math.max(0, Math.min(115, pctMvc)),
      rawNorm,
      leadOff: Boolean(leadOff),
      repMarker: null,
    });
    if (this.points.length > this.capacity) {
      this.points.shift();
    }

    // Falls gerade eine Rep gezählt wurde, Peak in den letzten ~70 Punkten markieren
    if (repCompleted && this.points.length > 5) {
      const lookback = Math.min(this.points.length, 90);
      let bestIdx = this.points.length - 1;
      let bestVal = -1;
      for (let i = this.points.length - lookback; i < this.points.length; i++) {
        if (this.points[i].pct > bestVal) {
          bestVal = this.points[i].pct;
          bestIdx = i;
        }
      }
      this.points[bestIdx].repMarker = `#${repCompleted.rep}`;
    }
  }

  render() {
    this.resizeIfNeeded();
    const ctx = this.ctx;
    const w = this.w || 320;
    const h = this.h || 210;
    const padL = 34;
    const padR = 10;
    const padT = 14;
    const padB = 20;
    const plotW = Math.max(10, w - padL - padR);
    const plotH = Math.max(10, h - padT - padB);
    const maxY = 110;

    const toY = (val) => padT + plotH * (1 - Math.max(0, Math.min(maxY, val)) / maxY);
    const toX = (idx) => padL + (idx / (this.capacity - 1)) * plotW;

    // Hintergrund
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070c17';
    ctx.fillRect(0, 0, w, h);

    // Horizontale Grid-Linien (0, 25, 50, 75, 100 %)
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const val of [0, 25, 50, 75, 100]) {
      const y = toY(val);
      ctx.strokeStyle = val === 0 ? '#334155' : 'rgba(51, 65, 85, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.fillText(`${val}%`, padL - 6, y);
    }

    // Hysterese-Band (zwischen lowThreshold und thresholdPct)
    const yHigh = toY(this.thresholdPct);
    const yLow = toY(this.thresholdPct * this.hysteresisFactor);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
    ctx.fillRect(padL, yHigh, plotW, yLow - yHigh);

    // Untere Hysterese-Grenze (gepunktet)
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, yLow);
    ctx.lineTo(w - padR, yLow);
    ctx.stroke();

    // Schwellenwert-Linie (Threshold)
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, yHigh);
    ctx.lineTo(w - padR, yHigh);
    ctx.stroke();
    ctx.restore();

    // Schwellenwert-Label
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'right';
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.fillText(`Schwelle ${Math.round(this.thresholdPct)}%`, w - padR - 4, Math.max(padT + 8, yHigh - 8));

    if (this.points.length < 2) {
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.font = '500 12px Inter, system-ui, sans-serif';
      ctx.fillText('Tippe oben auf „BLE verbinden“ oder „Demo starten“', padL + plotW / 2, padT + plotH * 0.78);
      return;
    }

    const offset = this.capacity - this.points.length;

    // Optionales Rohsignal-Overlay (AC-Wellenform um 50% Mittellinie)
    if (this.showRawOverlay) {
      ctx.beginPath();
      for (let i = 0; i < this.points.length; i++) {
        const x = toX(offset + i);
        const y = toY(this.points[i].rawNorm);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Flächen-Gradient unter der EMG-Hüllkurve
    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, 'rgba(16, 185, 129, 0.48)');
    grad.addColorStop(0.65, 'rgba(16, 185, 129, 0.14)');
    grad.addColorStop(1, 'rgba(16, 185, 129, 0.01)');

    ctx.beginPath();
    const firstX = toX(offset);
    ctx.moveTo(firstX, toY(0));
    for (let i = 0; i < this.points.length; i++) {
      ctx.lineTo(toX(offset + i), toY(this.points[i].pct));
    }
    ctx.lineTo(toX(offset + this.points.length - 1), toY(0));
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Leuchtende Hauptkurve (Envelope)
    ctx.beginPath();
    for (let i = 0; i < this.points.length; i++) {
      const x = toX(offset + i);
      const y = toY(this.points[i].pct);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const lastPt = this.points[this.points.length - 1];
    ctx.strokeStyle = lastPt.leadOff
      ? '#ef4444'
      : lastPt.pct >= this.thresholdPct
      ? '#34d399'
      : '#10b981';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Aktueller Punkt-Indikator rechts
    const lx = toX(offset + this.points.length - 1);
    const ly = toY(lastPt.pct);
    ctx.beginPath();
    ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = lastPt.pct >= this.thresholdPct ? '#fbbf24' : '#34d399';
    ctx.fill();

    // Rep-Peak-Badges zeichnen
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < this.points.length; i++) {
      const pt = this.points[i];
      if (!pt.repMarker) continue;
      const x = toX(offset + i);
      const y = toY(pt.pct);

      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const badgeY = Math.max(padT + 10, y - 13);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(pt.repMarker, x, badgeY);
    }

    // Zeitachsen-Hinweis
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'left';
    ctx.font = '10px Inter, system-ui, sans-serif';
    ctx.fillText('← 5 Sek. Verlauf (50 Hz Envelope)', padL, h - 6);
  }
}
