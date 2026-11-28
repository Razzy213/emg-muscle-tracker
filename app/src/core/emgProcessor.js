/**
 * EMG-Auswertungs-Engine:
 *  - Ruhe- & Maximalanspannungs-Kalibrierung (%MVC)
 *  - Wiederholungszählung mit Hysterese, Mindest-Haltezeit & Sperrzeit
 *  - Form-/Tempo-Coach (Time Under Tension, Peak-Bewertung)
 *  - Wissenschaftliche KOL-Hypothesen-Auswertung (H1, H2, H3) & CSV-Export
 */

const STORAGE_KEY_SETS = 'emg_tracker_saved_sets_v1';
const STORAGE_KEY_CAL = 'emg_tracker_calibration_v1';

export class EmgProcessor {
  constructor() {
    const savedCal = this._loadCalibration();
    this.restBaseline = savedCal.restBaseline ?? 55;
    this.mvcPeak = savedCal.mvcPeak ?? 880;
    this.thresholdPct = 50;
    this.hysteresisFactor = 0.65; // Muss unter 65 % des Schwellenwerts fallen
    this.minHoldMs = 160;         // Ignoriert kurze Störspitzen < 160 ms
    this.minRefractoryMs = 450;   // Verhindert Doppelzählung

    // Kalibrierungs-Assistent
    this.calPhase = null; // null | 'rest' | 'mvc'
    this.calSamples = [];
    this.calEndsAt = 0;

    // Laufender Satz
    this.resetSet();

    // Gespeicherte Sätze (localStorage)
    this.savedSets = this._loadSavedSets();
  }

  _loadCalibration() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_CAL) || '{}');
    } catch (_) {
      return {};
    }
  }

  _saveCalibration() {
    try {
      localStorage.setItem(
        STORAGE_KEY_CAL,
        JSON.stringify({ restBaseline: this.restBaseline, mvcPeak: this.mvcPeak })
      );
    } catch (_) {}
  }

  _loadSavedSets() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY_SETS) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  _persistSets() {
    try {
      localStorage.setItem(STORAGE_KEY_SETS, JSON.stringify(this.savedSets));
    } catch (_) {}
  }

  resetSet() {
    this.repCount = 0;
    this.reps = []; // { rep, peakPct, peakEnv, meanEnv, durationMs, feedback, timestamp }
    this.inContraction = false;
    this.aboveThresholdSince = 0;
    this.contractionStartMs = 0;
    this.contractionPeakPct = 0;
    this.contractionPeakEnv = 0;
    this.contractionEnvSum = 0;
    this.contractionEnvCount = 0;
    this.lastRepEndMs = 0;
    this.totalTutMs = 0;
    this.peakSessionPct = 0;
    this.restEnvSum = 0;
    this.restEnvCount = 0;
    this.activeEnvSum = 0;
    this.activeEnvCount = 0;
    this.lastFeedback = 'Bereit — spanne kontrolliert über den Schwellenwert an.';
    this.sessionLog = []; // Max 30.000 Samples (~10 min bei 50 Hz) für CSV-Export
  }

  startCalibration(phase, durationMs = 3000) {
    this.calPhase = phase;
    this.calSamples = [];
    this.calEndsAt = Date.now() + durationMs;
  }

  /**
   * Verarbeitet ein eingehendes 50-Hz-Sensorpaket.
   * Gibt aufbereitete Messwerte + eventuelles Rep-Event zurück.
   */
  processSample(sample, meta = {}) {
    const now = sample.receivedAt || Date.now();
    let calResult = null;

    // 1) Aktive Kalibrierung sammeln
    if (this.calPhase && !sample.leadOff) {
      this.calSamples.push(sample.rmsEnv);
      if (now >= this.calEndsAt) {
        if (this.calSamples.length >= 10) {
          const sorted = [...this.calSamples].sort((a, b) => a - b);
          if (this.calPhase === 'rest') {
            // Median verhindert Ausreißer
            this.restBaseline = Math.round(sorted[Math.floor(sorted.length * 0.5)]);
            if (this.mvcPeak < this.restBaseline + 180) {
              this.mvcPeak = this.restBaseline + 500;
            }
            calResult = { phase: 'rest', value: this.restBaseline };
          } else if (this.calPhase === 'mvc') {
            // 90. Perzentil = stabiles Maximal-Plateau statt Einzelspike
            const p90 = Math.round(sorted[Math.floor(sorted.length * 0.9)]);
            this.mvcPeak = Math.max(this.restBaseline + 150, p90);
            calResult = { phase: 'mvc', value: this.mvcPeak };
          }
          this._saveCalibration();
        }
        this.calPhase = null;
        this.calSamples = [];
      }
    }

    // 2) Normalisierung auf %MVC (0..120%)
    const span = Math.max(120, this.mvcPeak - this.restBaseline);
    const pctMvc = sample.leadOff
      ? 0
      : Math.max(0, Math.min(120, ((sample.rmsEnv - this.restBaseline) / span) * 100));

    // Spannung in mV (ESP32 12-Bit ADC @ 3,3V)
    const rawMv = (sample.rawAdc / 4095) * 3300;
    const envMv = (sample.rmsEnv / 4095) * 3300;

    if (pctMvc > this.peakSessionPct) {
      this.peakSessionPct = pctMvc;
    }

    // 3) Ruhe- vs. Aktiv-Statistik für KOL-Hypothese H1 sammeln
    if (!sample.leadOff) {
      const lowCut = this.thresholdPct * 0.4;
      if (pctMvc < lowCut) {
        this.restEnvSum += sample.rmsEnv;
        this.restEnvCount++;
      } else if (pctMvc >= this.thresholdPct) {
        this.activeEnvSum += sample.rmsEnv;
        this.activeEnvCount++;
      }
    }

    // 4) Wiederholungszählung (Peak + Hysterese + Mindest-Haltezeit + Sperrzeit)
    let repCompleted = null;
    const lowThreshold = this.thresholdPct * this.hysteresisFactor;

    if (sample.leadOff) {
      this.inContraction = false;
      this.aboveThresholdSince = 0;
    } else if (!this.inContraction) {
      if (pctMvc >= this.thresholdPct && now - this.lastRepEndMs >= this.minRefractoryMs) {
        if (this.aboveThresholdSince === 0) {
          this.aboveThresholdSince = now;
        }
        if (now - this.aboveThresholdSince >= this.minHoldMs) {
          // Echte Muskelkontraktion erkannt!
          this.inContraction = true;
          this.contractionStartMs = this.aboveThresholdSince;
          this.contractionPeakPct = pctMvc;
          this.contractionPeakEnv = sample.rmsEnv;
          this.contractionEnvSum = sample.rmsEnv;
          this.contractionEnvCount = 1;
        }
      } else {
        this.aboveThresholdSince = 0;
      }
    } else {
      // Innerhalb der Kontraktion: Peak & Mittelwert verfolgen
      if (pctMvc > this.contractionPeakPct) {
        this.contractionPeakPct = pctMvc;
      }
      if (sample.rmsEnv > this.contractionPeakEnv) {
        this.contractionPeakEnv = sample.rmsEnv;
      }
      this.contractionEnvSum += sample.rmsEnv;
      this.contractionEnvCount++;

      // Abfall unter Hysterese-Grenze -> Wiederholung abgeschlossen!
      if (pctMvc <= lowThreshold) {
        const durationMs = Math.max(200, now - this.contractionStartMs);
        this.repCount++;
        this.totalTutMs += durationMs;
        this.lastRepEndMs = now;

        const feedback = this._evaluateRepForm(this.contractionPeakPct, durationMs);
        this.lastFeedback = feedback.text;

        repCompleted = {
          rep: this.repCount,
          peakPct: Math.round(this.contractionPeakPct),
          peakEnv: Math.round(this.contractionPeakEnv),
          meanEnv: Math.round(this.contractionEnvSum / Math.max(1, this.contractionEnvCount)),
          durationMs,
          feedback: feedback.text,
          quality: feedback.level,
          timestamp: now,
        };
        this.reps.push(repCompleted);

        this.inContraction = false;
        this.aboveThresholdSince = 0;
      }
    }

    // 5) Rohdaten-Logging für CSV-Export (Ringpuffer bis 30.000 Zeilen)
    if (this.sessionLog.length >= 30000) {
      this.sessionLog.shift();
    }
    this.sessionLog.push({
      iso: new Date(now).toISOString(),
      rawAdc: sample.rawAdc,
      rmsEnv: sample.rmsEnv,
      peakEnv: sample.peakEnv,
      pctMvc: Number(pctMvc.toFixed(1)),
      repCount: this.repCount,
      leadOff: sample.leadOff ? 1 : 0,
      exercise: meta.exerciseId || 'biceps_curl',
      weightKg: meta.weightKg ?? 0,
    });

    return {
      ...sample,
      pctMvc,
      rawMv,
      envMv,
      inContraction: this.inContraction,
      repCount: this.repCount,
      repCompleted,
      calResult,
      calRemainingMs: this.calPhase ? Math.max(0, this.calEndsAt - now) : 0,
    };
  }

  _evaluateRepForm(peakPct, durationMs) {
    if (durationMs < 650) {
      return {
        level: 'warn',
        text: 'Zu schnell / Schwung! Kontrollierter absenken (Ziel: 1,5–3 s).',
      };
    }
    if (peakPct >= 78 && durationMs >= 1000) {
      return {
        level: 'great',
        text: 'Starke Peak-Kontraktion & sauberes Tempo — Top Ausführung!',
      };
    }
    if (peakPct < this.thresholdPct + 12) {
      return {
        level: 'info',
        text: 'Knapp über Schwellenwert — am oberen Punkt kurz voll anspannen.',
      };
    }
    return {
      level: 'good',
      text: 'Saubere Wiederholung mit guter Muskelspannung.',
    };
  }

  getLiveH1Ratio() {
    const restMean = this.restEnvCount >= 5 ? this.restEnvSum / this.restEnvCount : this.restBaseline;
    const activeMean =
      this.activeEnvCount >= 5
        ? this.activeEnvSum / this.activeEnvCount
        : this.reps.length > 0
        ? this.reps.reduce((a, r) => a + r.meanEnv, 0) / this.reps.length
        : 0;
    const ratio = restMean > 1 && activeMean > 0 ? activeMean / restMean : 0;
    return {
      restMean: Math.round(restMean),
      activeMean: Math.round(activeMean),
      ratio: Number(ratio.toFixed(2)),
    };
  }

  saveCurrentSet({ exerciseId, exerciseName, weightKg, notes = '' }) {
    const h1 = this.getLiveH1Ratio();
    const avgPeakPct =
      this.reps.length > 0
        ? Math.round(this.reps.reduce((s, r) => s + r.peakPct, 0) / this.reps.length)
        : Math.round(this.peakSessionPct);
    const avgPeakEnv =
      this.reps.length > 0
        ? Math.round(this.reps.reduce((s, r) => s + r.peakEnv, 0) / this.reps.length)
        : h1.activeMean;

    const record = {
      id: `set_${Date.now()}`,
      savedAt: new Date().toISOString(),
      exerciseId,
      exerciseName,
      weightKg: Number(weightKg) || 0,
      repCount: this.repCount,
      avgPeakPct,
      maxPeakPct: Math.round(this.peakSessionPct),
      avgPeakEnv,
      restMeanEnv: h1.restMean,
      activeMeanEnv: h1.activeMean,
      h1Ratio: h1.ratio,
      totalTutMs: this.totalTutMs,
      thresholdPct: this.thresholdPct,
      reps: this.reps.map((r) => ({ ...r })),
      notes,
    };

    this.savedSets.unshift(record);
    this._persistSets();
    return record;
  }

  deleteSet(setId) {
    this.savedSets = this.savedSets.filter((s) => s.id !== setId);
    this._persistSets();
  }

  clearAllSets() {
    this.savedSets = [];
    this._persistSets();
  }

  /**
   * Berechnet die automatische KOL-Hypothesen-Auswertung (H1, H2, H3)
   * aus den gespeicherten Sätzen (plus optional laufendem Satz).
   */
  computeKolSummary(filterExerciseId = 'all') {
    const sets =
      filterExerciseId === 'all'
        ? this.savedSets
        : this.savedSets.filter((s) => s.exerciseId === filterExerciseId);

    // H1: Signal Anspannung / Ruhe >= 2.0 : 1
    const validH1 = sets.filter((s) => s.h1Ratio > 0);
    const h1AvgRatio =
      validH1.length > 0
        ? Number((validH1.reduce((acc, s) => acc + s.h1Ratio, 0) / validH1.length).toFixed(2))
        : this.getLiveH1Ratio().ratio;
    const h1Passed = h1AvgRatio >= 2.0;

    // H2: Signalhöhe steigt mit Last (Gruppiert nach weightKg)
    const byWeight = new Map();
    for (const s of sets) {
      if (s.weightKg <= 0) continue;
      if (!byWeight.has(s.weightKg)) byWeight.set(s.weightKg, []);
      byWeight.get(s.weightKg).push(s);
    }
    const loadGroups = [...byWeight.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([weightKg, list]) => ({
        weightKg,
        setCount: list.length,
        meanPeakPct: Math.round(list.reduce((a, s) => a + s.avgPeakPct, 0) / list.length),
        meanPeakEnv: Math.round(list.reduce((a, s) => a + s.avgPeakEnv, 0) / list.length),
      }));

    let h2Passed = null;
    if (loadGroups.length >= 2) {
      let monotonic = true;
      for (let i = 1; i < loadGroups.length; i++) {
        if (loadGroups[i].meanPeakEnv <= loadGroups[i - 1].meanPeakEnv) {
          monotonic = false;
        }
      }
      h2Passed = monotonic;
    }

    // H3: Ermüdung gegen Satzende (Amplitude erste 2-3 Reps vs. letzte 2-3 Reps)
    const fatigueSets = sets.filter((s) => s.reps && s.reps.length >= 4);
    let h3DeltaPct = null;
    let h3Series = [];
    if (fatigueSets.length > 0) {
      const latest = fatigueSets[0];
      h3Series = latest.reps.map((r) => ({ rep: r.rep, peakPct: r.peakPct, peakEnv: r.peakEnv }));
      const k = Math.min(3, Math.floor(latest.reps.length / 2));
      const startAvg = latest.reps.slice(0, k).reduce((a, r) => a + r.peakEnv, 0) / k;
      const endAvg = latest.reps.slice(-k).reduce((a, r) => a + r.peakEnv, 0) / k;
      if (startAvg > 0) {
        h3DeltaPct = Number((((endAvg - startAvg) / startAvg) * 100).toFixed(1));
      }
    }

    return {
      totalSets: sets.length,
      h1: { ratio: h1AvgRatio, target: 2.0, passed: validH1.length > 0 || h1AvgRatio > 0 ? h1Passed : null },
      h2: { loadGroups, passed: h2Passed },
      h3: {
        deltaPct: h3DeltaPct,
        passed: h3DeltaPct !== null ? h3DeltaPct > 3.0 : null,
        series: h3Series,
      },
    };
  }

  exportRawCsv() {
    const header = 'timestamp,raw_adc,rms_envelope,peak_envelope,pct_mvc,wiederholungen,lead_off,uebung,gewicht_kg';
    const rows = this.sessionLog.map(
      (r) =>
        `${r.iso},${r.rawAdc},${r.rmsEnv},${r.peakEnv},${r.pctMvc},${r.repCount},${r.leadOff},${r.exercise},${r.weightKg}`
    );
    return [header, ...rows].join('\n');
  }

  exportKolSummaryCsv() {
    const header =
      'datum,uebung,gewicht_kg,wiederholungen,ruhe_mittel_env,aktiv_mittel_env,h1_verhaeltnis,durchschnitt_peak_pct,max_peak_pct,tut_sekunden,notizen';
    const rows = this.savedSets.map((s) =>
      [
        s.savedAt,
        `"${s.exerciseName}"`,
        s.weightKg,
        s.repCount,
        s.restMeanEnv,
        s.activeMeanEnv,
        s.h1Ratio,
        s.avgPeakPct,
        s.maxPeakPct,
        (s.totalTutMs / 1000).toFixed(1),
        `"${(s.notes || '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    return [header, ...rows].join('\n');
  }
}
