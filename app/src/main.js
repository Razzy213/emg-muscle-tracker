import './styles/main.css';
import { SensorConnection } from './core/sensorConnection.js';
import { EmgProcessor } from './core/emgProcessor.js';
import { EXERCISES, renderPlacementSvg } from './data/exercises.js';
import { LiveEmgGraph } from './ui/liveGraph.js';
import { StlCaseViewer } from './ui/stlViewer.js';

// -------------------- Audio Beep (Web Audio API — kein Audiofile nötig) --------------------
let audioCtx = null;
function playRepBeep(isStrong = false) {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isStrong ? 880 : 660, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.09, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.13);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.14);
  } catch (_) {}
}

function downloadTextFile(filename, content, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// -------------------- App Initialisierung --------------------
const processor = new EmgProcessor();
const graph = new LiveEmgGraph(document.getElementById('emgCanvas'));
const stlViewer = new StlCaseViewer(document.getElementById('stlCanvas'));

let selectedExerciseId = EXERCISES[0].id;
let selectedGroup = 'Alle';
let soundEnabled = true;
let hapticEnabled = true;
let toastTimer = null;

// DOM References
const el = {
  connectionPill: document.getElementById('connectionPill'),
  connectionLabel: document.getElementById('connectionLabel'),
  statusSub: document.getElementById('statusSub'),
  leadOffBanner: document.getElementById('leadOffBanner'),
  calBanner: document.getElementById('calBanner'),
  calBannerText: document.getElementById('calBannerText'),
  calCountdown: document.getElementById('calCountdown'),

  btnConnectBle: document.getElementById('btnConnectBle'),
  btnConnectDemo: document.getElementById('btnConnectDemo'),
  btnConnectSerial: document.getElementById('btnConnectSerial'),
  btnDisconnect: document.getElementById('btnDisconnect'),

  selectExercise: document.getElementById('selectExercise'),
  inputWeight: document.getElementById('inputWeight'),

  repCard: document.getElementById('repCard'),
  repCountDisplay: document.getElementById('repCountDisplay'),
  tutDisplay: document.getElementById('tutDisplay'),
  h1LiveDisplay: document.getElementById('h1LiveDisplay'),
  mvcDisplay: document.getElementById('mvcDisplay'),
  mvcBarFill: document.getElementById('mvcBarFill'),
  mvcBarThresh: document.getElementById('mvcBarThresh'),
  peakDisplay: document.getElementById('peakDisplay'),
  mvDisplay: document.getElementById('mvDisplay'),

  coachStrip: document.getElementById('coachStrip'),
  coachText: document.getElementById('coachText'),
  filterStatusHint: document.getElementById('filterStatusHint'),
  toggleRawOverlay: document.getElementById('toggleRawOverlay'),

  sliderThreshold: document.getElementById('sliderThreshold'),
  thresholdValueLabel: document.getElementById('thresholdValueLabel'),

  demoControlsCard: document.getElementById('demoControlsCard'),
  btnManualFlex: document.getElementById('btnManualFlex'),
  toggleDemoAuto: document.getElementById('toggleDemoAuto'),
  toggleDemoLeadOff: document.getElementById('toggleDemoLeadOff'),

  btnCalRest: document.getElementById('btnCalRest'),
  btnCalMvc: document.getElementById('btnCalMvc'),
  btnSaveSet: document.getElementById('btnSaveSet'),
  btnResetSet: document.getElementById('btnResetSet'),
  toggleSound: document.getElementById('toggleSound'),
  toggleHaptic: document.getElementById('toggleHaptic'),
  calValuesDisplay: document.getElementById('calValuesDisplay'),

  hwFilterCard: document.getElementById('hwFilterCard'),
  btnBlinkLed: document.getElementById('btnBlinkLed'),
  toggleHwNotch: document.getElementById('toggleHwNotch'),
  toggleHwHpf: document.getElementById('toggleHwHpf'),

  exerciseGroupPills: document.getElementById('exerciseGroupPills'),
  exerciseCardsContainer: document.getElementById('exerciseCardsContainer'),

  kolExerciseFilter: document.getElementById('kolExerciseFilter'),
  btnExportKolCsv: document.getElementById('btnExportKolCsv'),
  btnExportRawCsv: document.getElementById('btnExportRawCsv'),
  h1Badge: document.getElementById('h1Badge'),
  h1MetricValue: document.getElementById('h1MetricValue'),
  h2Badge: document.getElementById('h2Badge'),
  h2ChartContainer: document.getElementById('h2ChartContainer'),
  h3Badge: document.getElementById('h3Badge'),
  h3MetricValue: document.getElementById('h3MetricValue'),
  h3ChartContainer: document.getElementById('h3ChartContainer'),

  sliderExplode: document.getElementById('sliderExplode'),
  explodeLabel: document.getElementById('explodeLabel'),
  chkBase: document.getElementById('chkBase'),
  chkDivider: document.getElementById('chkDivider'),
  chkLid: document.getElementById('chkLid'),

  historyStatsSummary: document.getElementById('historyStatsSummary'),
  btnClearHistory: document.getElementById('btnClearHistory'),
  historyListContainer: document.getElementById('historyListContainer'),
  toast: document.getElementById('toast'),
};

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2800);
}

function getSelectedExercise() {
  return EXERCISES.find((e) => e.id === selectedExerciseId) || EXERCISES[0];
}

function updateCalibrationReadout() {
  el.calValuesDisplay.textContent = `Basis: Ruhe ${processor.restBaseline} | Max (MVC) ${processor.mvcPeak}`;
}

function updateThresholdUi(val) {
  processor.thresholdPct = Number(val);
  graph.setThreshold(processor.thresholdPct);
  el.sliderThreshold.value = String(processor.thresholdPct);
  el.thresholdValueLabel.textContent = `${processor.thresholdPct} %`;
  el.mvcBarThresh.style.left = `${Math.min(98, Math.max(2, processor.thresholdPct))}%`;
}

// -------------------- Sensor Connection --------------------
const sensor = new SensorConnection({
  onSample: (sample) => {
    const processed = processor.processSample(sample, {
      exerciseId: selectedExerciseId,
      weightKg: Number(el.inputWeight.value) || 0,
    });

    graph.pushPoint(processed);

    // Lead-Off Warnung
    el.leadOffBanner.classList.toggle('hidden', !processed.leadOff);

    // Kalibrierungs-Countdown
    if (processor.calPhase) {
      el.calBanner.classList.remove('hidden');
      el.calCountdown.textContent = `${(processed.calRemainingMs / 1000).toFixed(1)} s`;
    } else if (processed.calResult) {
      el.calBanner.classList.add('hidden');
      updateCalibrationReadout();
      if (processed.calResult.phase === 'rest') {
        showToast(`✓ Ruhe-Basis gespeichert (${processed.calResult.value})`);
      } else {
        showToast(`✓ Maximalspannung (100 % MVC) gespeichert (${processed.calResult.value})`);
      }
    }

    // Live-Anzeigen aktualisieren
    const pctRound = Math.round(processed.pctMvc);
    el.mvcDisplay.textContent = `${pctRound}%`;
    el.mvcBarFill.style.width = `${Math.min(100, pctRound)}%`;
    el.peakDisplay.textContent = `${Math.round(processor.peakSessionPct)}%`;
    el.mvDisplay.textContent = `${Math.round(processed.envMv)} mV`;
    el.repCountDisplay.textContent = String(processed.repCount);
    el.tutDisplay.textContent = `TUT ${(processor.totalTutMs / 1000).toFixed(1)} s`;

    const h1 = processor.getLiveH1Ratio();
    el.h1LiveDisplay.textContent = h1.ratio > 0 ? `H1 ${h1.ratio}:1` : 'H1 —';

    // Rep-Feedback (Audio + Vibration + Visual Pulse)
    if (processed.repCompleted) {
      el.repCard.classList.add('pulse');
      setTimeout(() => el.repCard.classList.remove('pulse'), 360);

      el.coachText.textContent = `Rep #${processed.repCompleted.rep} (${processed.repCompleted.peakPct}% Peak, ${(processed.repCompleted.durationMs / 1000).toFixed(1)}s): ${processed.repCompleted.feedback}`;
      el.coachStrip.classList.toggle('warn', processed.repCompleted.quality === 'warn');

      if (soundEnabled) {
        playRepBeep(processed.repCompleted.quality === 'great');
      }
      if (hapticEnabled && navigator.vibrate) {
        navigator.vibrate(processed.repCompleted.quality === 'warn' ? [40, 40, 40] : 55);
      }
    }
  },
  onStatusChange: ({ mode, deviceName, detail }) => {
    el.connectionPill.className = 'status-pill';
    el.demoControlsCard.classList.add('hidden');
    el.hwFilterCard.classList.add('hidden');
    el.btnDisconnect.classList.add('hidden');

    if (mode === 'ble') {
      el.connectionPill.classList.add('connected-ble');
      el.connectionLabel.textContent = 'BLE Aktiv';
      el.statusSub.textContent = deviceName;
      el.btnDisconnect.classList.remove('hidden');
      el.hwFilterCard.classList.remove('hidden');
      showToast('⚡ Verbunden mit ESP32 per Bluetooth!');
    } else if (mode === 'serial') {
      el.connectionPill.classList.add('connected-serial');
      el.connectionLabel.textContent = 'USB Aktiv';
      el.statusSub.textContent = 'USB Tisch-Test (nicht am Körper!)';
      el.btnDisconnect.classList.remove('hidden');
      el.hwFilterCard.classList.remove('hidden');
      showToast('USB-Serial verbunden (nur für Tisch-Test verwenden)');
    } else if (mode === 'demo') {
      el.connectionPill.classList.add('connected-demo');
      el.connectionLabel.textContent = 'Demo-Modus';
      el.statusSub.textContent = '50 Hz EMG-Simulation';
      el.demoControlsCard.classList.remove('hidden');
      el.btnDisconnect.classList.remove('hidden');
      sensor.setDemoOptions({
        autoSet: el.toggleDemoAuto.checked,
        leadOff: el.toggleDemoLeadOff.checked,
        weightKg: Number(el.inputWeight.value) || 10,
      });
      showToast('▶ Demo-Modus gestartet — realistisches EMG-Signal aktiv');
    } else if (mode === 'connecting') {
      el.connectionLabel.textContent = 'Verbinde...';
      el.statusSub.textContent = detail;
    } else {
      el.connectionLabel.textContent = 'Getrennt';
      el.statusSub.textContent = detail || 'ESP32 BLE • AD8232 • KOL';
      el.leadOffBanner.classList.add('hidden');
    }
  },
});

// 60fps Render-Loop für den Live-Graphen
function animLoop() {
  graph.render();
  requestAnimationFrame(animLoop);
}
requestAnimationFrame(animLoop);

// -------------------- Tab Navigation --------------------
const navButtons = document.querySelectorAll('.nav-item');
const panels = document.querySelectorAll('.tab-panel');

function switchTab(tabId) {
  navButtons.forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
  panels.forEach((p) => p.classList.toggle('active', p.id === `tab-${tabId}`));

  if (tabId === 'kol') renderKolLab();
  if (tabId === 'history') renderHistory();
  if (tabId === 'blueprint') {
    stlViewer.loadParts().then(() => stlViewer.render());
  }
}

navButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// -------------------- Exercise Dropdown & SENIAM Atlas --------------------
function populateExerciseSelects() {
  el.selectExercise.innerHTML = EXERCISES.map(
    (e) => `<option value="${e.id}">${e.name} (${e.group})</option>`
  ).join('');
  el.selectExercise.value = selectedExerciseId;

  el.kolExerciseFilter.innerHTML =
    `<option value="all">Alle Übungen kombiniert</option>` +
    EXERCISES.map((e) => `<option value="${e.id}">${e.name}</option>`).join('');
}

function renderExerciseAtlas() {
  const groups = ['Alle', ...new Set(EXERCISES.map((e) => e.group))];
  el.exerciseGroupPills.innerHTML = groups
    .map(
      (g) =>
        `<button class="pill-btn ${g === selectedGroup ? 'active' : ''}" data-group="${g}">${g}</button>`
    )
    .join('');

  el.exerciseGroupPills.querySelectorAll('.pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedGroup = btn.dataset.group;
      renderExerciseAtlas();
    });
  });

  const filtered =
    selectedGroup === 'Alle' ? EXERCISES : EXERCISES.filter((e) => e.group === selectedGroup);

  el.exerciseCardsContainer.innerHTML = filtered
    .map(
      (ex) => `
      <article class="card ex-card">
        <div>${renderPlacementSvg(ex.svgType)}</div>
        <div>
          <h3 class="ex-title">${ex.name}</h3>
          <div class="ex-muscle">${ex.muscle} • Tempo: ${ex.targetTempo}</div>
          <ul class="pad-list">
            <li><span class="pad-dot dot-red"></span><strong>Rot (RA):</strong> ${ex.ra}</li>
            <li><span class="pad-dot dot-yellow"></span><strong>Gelb (LA):</strong> ${ex.la}</li>
            <li><span class="pad-dot dot-green"></span><strong>Grün (RL):</strong> ${ex.rl}</li>
          </ul>
          <div class="ex-tip"><strong>Kontakt-Tipp:</strong> ${ex.contactTip}</div>
          <div class="ex-tip" style="border-left-color: #38bdf8;"><strong>Technik &amp; Schutz:</strong> ${ex.formCue}</div>
          <div class="ex-actions">
            <span class="tag tag-emerald">Empf. Schwelle: ${ex.recommendedThreshold}%</span>
            <button class="btn btn-primary btn-sm" data-pick-ex="${ex.id}">Für Live-Training wählen →</button>
          </div>
        </div>
      </article>
    `
    )
    .join('');

  el.exerciseCardsContainer.querySelectorAll('[data-pick-ex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pick-ex');
      const ex = EXERCISES.find((e) => e.id === id);
      if (!ex) return;
      selectedExerciseId = ex.id;
      el.selectExercise.value = ex.id;
      updateThresholdUi(ex.recommendedThreshold);
      showToast(`💪 ${ex.name} aktiviert (Schwelle ${ex.recommendedThreshold}%)`);
      switchTab('live');
    });
  });
}

// -------------------- KOL-Labor Renderer --------------------
function renderKolLab() {
  const filterId = el.kolExerciseFilter.value || 'all';
  const summary = processor.computeKolSummary(filterId);

  // H1
  el.h1MetricValue.textContent = summary.h1.ratio > 0 ? `${summary.h1.ratio} : 1` : '— : 1';
  el.h1Badge.className = 'status-badge';
  if (summary.h1.passed === true) {
    el.h1Badge.textContent = '✓ Bestätigt (≥ 2:1)';
    el.h1Badge.classList.add('pass');
  } else if (summary.h1.passed === false) {
    el.h1Badge.textContent = 'Unter Ziel (< 2:1)';
    el.h1Badge.classList.add('fail');
  } else {
    el.h1Badge.textContent = 'Noch keine Messung';
  }

  // H2
  el.h2Badge.className = 'status-badge';
  if (summary.h2.passed === true) {
    el.h2Badge.textContent = '✓ Steigt mit Last';
    el.h2Badge.classList.add('pass');
  } else if (summary.h2.passed === false) {
    el.h2Badge.textContent = 'Nicht eindeutig';
    el.h2Badge.classList.add('fail');
  } else {
    el.h2Badge.textContent = 'Min. 2 Gewichte nötig';
  }

  if (summary.h2.loadGroups.length === 0) {
    el.h2ChartContainer.innerHTML =
      '<p class="hint-sm">Speichere Sätze mit verschiedenen Gewichten (z. B. 5 kg, 10 kg, 15 kg), um den H2-Lastvergleich zu sehen.</p>';
  } else {
    const maxEnv = Math.max(100, ...summary.h2.loadGroups.map((g) => g.meanPeakEnv));
    el.h2ChartContainer.innerHTML = summary.h2.loadGroups
      .map(
        (g) => `
        <div class="bar-row">
          <strong class="mono">${g.weightKg} kg</strong>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.round((g.meanPeakEnv / maxEnv) * 100)}%"></div></div>
          <span class="mono">${g.meanPeakPct}% (${g.setCount}×)</span>
        </div>
      `
      )
      .join('');
  }

  // H3
  el.h3Badge.className = 'status-badge';
  if (summary.h3.deltaPct !== null) {
    const sign = summary.h3.deltaPct >= 0 ? '+' : '';
    el.h3MetricValue.textContent = `${sign}${summary.h3.deltaPct} %`;
    if (summary.h3.passed) {
      el.h3Badge.textContent = '✓ Ermüdungsanstieg';
      el.h3Badge.classList.add('pass');
    } else {
      el.h3Badge.textContent = 'Stabil / Kein Anstieg';
      el.h3Badge.classList.add('fail');
    }
  } else {
    el.h3MetricValue.textContent = '—';
    el.h3Badge.textContent = 'Satz ≥ 4 Reps nötig';
  }

  if (summary.h3.series.length === 0) {
    el.h3ChartContainer.innerHTML =
      '<p class="hint-sm">Speichere einen Satz mit mindestens 4 Wiederholungen, um den Ermüdungsverlauf (Rep 1 bis Satzende) auszuwerten.</p>';
  } else {
    const maxPeak = Math.max(100, ...summary.h3.series.map((r) => r.peakPct));
    el.h3ChartContainer.innerHTML = summary.h3.series
      .map(
        (r) => `
        <div class="bar-row">
          <span class="mono">Rep #${r.rep}</span>
          <div class="bar-track"><div class="bar-fill fatigue" style="width:${Math.round((r.peakPct / maxPeak) * 100)}%"></div></div>
          <span class="mono">${r.peakPct}% MVC</span>
        </div>
      `
      )
      .join('');
  }
}

// -------------------- Verlauf Renderer --------------------
function renderHistory() {
  const sets = processor.savedSets;
  const totalReps = sets.reduce((acc, s) => acc + s.repCount, 0);
  el.historyStatsSummary.textContent = `${sets.length} Sätze • ${totalReps} Wiederholungen gesamt`;

  if (sets.length === 0) {
    el.historyListContainer.innerHTML =
      '<div class="card"><p class="hint-sm">Noch keine Sätze gespeichert. Starte ein Training (oder Demo) im Live-Tab und tippe auf „Satz speichern“.</p></div>';
    return;
  }

  el.historyListContainer.innerHTML = sets
    .map((s) => {
      const dt = new Date(s.savedAt).toLocaleString('de-DE', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
      return `
        <div class="card history-item">
          <div>
            <strong>${s.exerciseName}</strong>
            <div class="history-meta">${dt} • ${s.weightKg} kg</div>
            <div class="history-chips mono">
              <span class="stat-chip">${s.repCount} Reps</span>
              <span class="stat-chip">Ø Peak ${s.avgPeakPct}%</span>
              <span class="stat-chip">H1 ${s.h1Ratio}:1</span>
              <span class="stat-chip">TUT ${(s.totalTutMs / 1000).toFixed(1)}s</span>
            </div>
          </div>
          <button class="btn btn-ghost btn-sm" data-del-set="${s.id}" aria-label="Satz löschen">✕</button>
        </div>
      `;
    })
    .join('');

  el.historyListContainer.querySelectorAll('[data-del-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      processor.deleteSet(btn.getAttribute('data-del-set'));
      renderHistory();
      showToast('Satz gelöscht');
    });
  });
}

// -------------------- Event Bindings --------------------
el.btnConnectBle.addEventListener('click', async () => {
  try {
    await sensor.connectBle();
  } catch (err) {
    showToast(err.message || 'BLE-Verbindung fehlgeschlagen');
  }
});

el.btnConnectSerial.addEventListener('click', async () => {
  try {
    await sensor.connectSerial();
  } catch (err) {
    showToast(err.message || 'USB-Serial nicht verfügbar');
  }
});

el.btnConnectDemo.addEventListener('click', () => {
  sensor.startDemo();
});

el.btnDisconnect.addEventListener('click', () => {
  sensor.disconnect();
  showToast('Verbindung getrennt');
});

el.selectExercise.addEventListener('change', () => {
  selectedExerciseId = el.selectExercise.value;
  const ex = getSelectedExercise();
  updateThresholdUi(ex.recommendedThreshold);
});

el.inputWeight.addEventListener('input', () => {
  sensor.setDemoOptions({ weightKg: Number(el.inputWeight.value) || 10 });
});

el.sliderThreshold.addEventListener('input', (e) => {
  updateThresholdUi(e.target.value);
});

el.toggleRawOverlay.addEventListener('change', (e) => {
  graph.setShowRaw(e.target.checked);
});

el.toggleSound.addEventListener('change', (e) => {
  soundEnabled = e.target.checked;
});

el.toggleHaptic.addEventListener('change', (e) => {
  hapticEnabled = e.target.checked;
});

// Demo-Simulator Controls
el.btnManualFlex.addEventListener('pointerdown', () => {
  el.toggleDemoAuto.checked = false;
  sensor.setDemoOptions({ autoSet: false, manualFlex: true });
});
const releaseFlex = () => sensor.setDemoOptions({ manualFlex: false });
el.btnManualFlex.addEventListener('pointerup', releaseFlex);
el.btnManualFlex.addEventListener('pointerleave', releaseFlex);
el.btnManualFlex.addEventListener('pointercancel', releaseFlex);

el.toggleDemoAuto.addEventListener('change', (e) => {
  sensor.setDemoOptions({ autoSet: e.target.checked });
});
el.toggleDemoLeadOff.addEventListener('change', (e) => {
  sensor.setDemoOptions({ leadOff: e.target.checked });
});

// Kalibrierung
el.btnCalRest.addEventListener('click', () => {
  if (sensor.mode === 'disconnected') {
    showToast('Bitte zuerst BLE verbinden oder Demo starten!');
    return;
  }
  el.calBannerText.textContent = '🧘 Muskel komplett entspannen — Ruhe-Basis wird gemessen...';
  el.calBanner.classList.remove('hidden');
  processor.startCalibration('rest', 3000);
});

el.btnCalMvc.addEventListener('click', () => {
  if (sensor.mode === 'disconnected') {
    showToast('Bitte zuerst BLE verbinden oder Demo starten!');
    return;
  }
  el.calBannerText.textContent = '💪 Jetzt 3 Sekunden MAXIMAL anspannen (100 % MVC)...';
  el.calBanner.classList.remove('hidden');
  processor.startCalibration('mvc', 3000);
});

// Satz speichern / zurücksetzen
el.btnSaveSet.addEventListener('click', () => {
  const ex = getSelectedExercise();
  const weightKg = Number(el.inputWeight.value) || 0;
  const saved = processor.saveCurrentSet({
    exerciseId: ex.id,
    exerciseName: ex.name,
    weightKg,
  });
  showToast(`💾 Gespeichert: ${saved.exerciseName} (${saved.weightKg} kg, ${saved.repCount} Reps)`);
  processor.resetSet();
  el.repCountDisplay.textContent = '0';
  el.tutDisplay.textContent = 'TUT 0,0 s';
  el.peakDisplay.textContent = '0%';
});

el.btnResetSet.addEventListener('click', () => {
  processor.resetSet();
  graph.clear();
  el.repCountDisplay.textContent = '0';
  el.tutDisplay.textContent = 'TUT 0,0 s';
  el.peakDisplay.textContent = '0%';
  el.h1LiveDisplay.textContent = 'H1 —';
  el.coachStrip.classList.remove('warn');
  el.coachText.textContent = 'Satz zurückgesetzt — bereit für den nächsten Satz.';
  showToast('Satz zurückgesetzt');
});

// ESP32 Hardware DSP Commands
el.btnBlinkLed.addEventListener('click', () => {
  sensor.sendCommand('B');
  showToast('💡 ESP32 Status-LED blinkt 2 Sekunden');
});
el.toggleHwNotch.addEventListener('change', (e) => {
  sensor.sendCommand(e.target.checked ? 'N' : 'n');
});
el.toggleHwHpf.addEventListener('change', (e) => {
  sensor.sendCommand(e.target.checked ? 'H' : 'h');
});

// KOL Exports
el.kolExerciseFilter.addEventListener('change', () => renderKolLab());
el.btnExportKolCsv.addEventListener('click', () => {
  if (processor.savedSets.length === 0) {
    showToast('Speichere zuerst mindestens einen Satz!');
    return;
  }
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  downloadTextFile(`KOL_Auswertung_${stamp}.csv`, processor.exportKolSummaryCsv());
  showToast('📊 KOL-Auswertung als CSV heruntergeladen');
});
el.btnExportRawCsv.addEventListener('click', () => {
  if (processor.sessionLog.length === 0) {
    showToast('Keine Messdaten im aktuellen Puffer!');
    return;
  }
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  downloadTextFile(`EMG_Rohdaten_${stamp}.csv`, processor.exportRawCsv());
  showToast(`📈 ${processor.sessionLog.length} Messpunkte als CSV exportiert`);
});

// 3D STL Viewer Controls
el.sliderExplode.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  el.explodeLabel.textContent = `${val} %`;
  stlViewer.setExplode(val / 100);
});
el.chkBase.addEventListener('change', (e) => stlViewer.setPartVisibility('base', e.target.checked));
el.chkDivider.addEventListener('change', (e) => stlViewer.setPartVisibility('divider', e.target.checked));
el.chkLid.addEventListener('change', (e) => stlViewer.setPartVisibility('lid', e.target.checked));

// History clear
el.btnClearHistory.addEventListener('click', () => {
  processor.clearAllSets();
  renderHistory();
  showToast('Verlauf geleert');
});

// PWA Service Worker registrieren
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Initial Render
populateExerciseSelects();
renderExerciseAtlas();
updateCalibrationReadout();
updateThresholdUi(EXERCISES[0].recommendedThreshold);
