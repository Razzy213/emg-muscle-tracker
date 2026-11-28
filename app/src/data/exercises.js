/**
 * Gym-Übungs- & SENIAM-Elektroden-Atlas.
 * Jede Übung liefert:
 *  - Zielmuskel (anatomischer Name)
 *  - Exakte Klebestellen für alle 3 Sticker (Rot RA, Gelb LA, Grün RL) nach SENIAM
 *  - Individuelles anatomisches SVG-Schema
 *  - Empfohlener Schwellenwert, Tempo & Verletzungspräventions-Hinweise
 */

export const EXERCISES = [
  {
    id: 'biceps_curl',
    name: 'Bizeps-Curls',
    muscle: 'M. biceps brachii',
    group: 'Arme',
    recommendedThreshold: 50,
    targetTempo: '1s hoch • 0,5s halten • 2s ab',
    ra: 'Oberer Muskelbauch (ca. 1/3 über Ellenbeuge, mittig)',
    la: '2 cm parallel darüber entlang der Muskelfaser',
    rl: 'Referenz: Außenknöchel am Ellenbogen (Olecranon) oder Handgelenk-Knochen',
    contactTip: 'Arm leicht anwinkeln, Muskelbauch ertasten und Sticker längs zum Oberarm kleben — nicht direkt in die Ellenbeuge!',
    formCue: 'Ellenbogen ruhig am Körper halten. Wenn der Peak unter 60 % abfällt, schwingst du aus dem Rücken statt aus dem Bizeps.',
    svgType: 'biceps',
  },
  {
    id: 'triceps_pushdown',
    name: 'Trizeps-Pushdowns',
    muscle: 'M. triceps brachii (Caput laterale)',
    group: 'Arme',
    recommendedThreshold: 52,
    targetTempo: '1s drücken • 0,5s Lockout • 2s hoch',
    ra: 'Äußerer Trizepskopf (halbe Strecke Schulter–Ellenbogen, außen hinten)',
    la: '2 cm direkt darüber in Faserverlauf',
    rl: 'Referenz: Ellenbogen-Knochen (Olecranon)',
    contactTip: 'Für den seitlichen Kopf Arm gegen Widerstand strecken, um den runden Muskelbauch klar zu fühlen.',
    formCue: 'Oberarme fixiert lassen und am untersten Punkt kurz voll durchstrecken für maximalen EMG-Peak.',
    svgType: 'triceps',
  },
  {
    id: 'bench_press',
    name: 'Bankdrücken / Liegestütze',
    muscle: 'M. pectoralis major',
    group: 'Brust',
    recommendedThreshold: 48,
    targetTempo: '2s ab • 0,5s Brust • 1s hoch',
    ra: 'Mittlere Brust, ca. 4 cm einwärts der vorderen Achselfalte',
    la: '2 cm schräg Richtung Brustbein (entlang Faserverlauf)',
    rl: 'Referenz: Schlüsselbein (Clavicula) oder Brustbein (Sternum)',
    contactTip: '⚠️ Linksseitig kann der AD8232 leichtes Herzsignal (EKG) mitmessen! Für sauberstes Brust-EMG bevorzugt RECHTE Brustseite messen.',
    formCue: 'Schulterblätter zusammenziehen, Ellenbogen ~45° — reduziert Schulterbelastung und erhöht die Brust-Aktivierung.',
    svgType: 'chest',
  },
  {
    id: 'lateral_raise',
    name: 'Seitheben (Schulter)',
    muscle: 'M. deltoideus medius',
    group: 'Schultern',
    recommendedThreshold: 45,
    targetTempo: '1s heben • 0,5s halten • 2s senken',
    ra: 'Mitte des seitlichen Deltamuskels (ca. 3 Finger unter Schulterdach)',
    la: '2 cm direkt darunter in Längsrichtung des Oberarms',
    rl: 'Referenz: Knöcherne Schulterhöhe (Acromion) oder Schlüsselbein',
    contactTip: 'Nicht zu weit nach oben Richtung Nacken kleben, sonst misst du den Trapezmuskel statt der seitlichen Schulter.',
    formCue: 'Arme leicht nach vorne (~20° Scapula-Ebene) bis maximal Schulterhöhe heben — schützt vor Impingement.',
    svgType: 'shoulder',
  },
  {
    id: 'lat_pulldown',
    name: 'Latziehen / Klimmzüge',
    muscle: 'M. latissimus dorsi',
    group: 'Rücken',
    recommendedThreshold: 45,
    targetTempo: '1s ziehen • 1s halten • 2s strecken',
    ra: 'Unterhalb des Schulterblatts, ca. 4 cm seitlich außen am Rücken',
    la: '2 cm schräg Richtung Achselhöhle (schräger Faserverlauf!)',
    rl: 'Referenz: Beckenkamm oder Wirbelsäulen-Dornfortsatz',
    contactTip: 'Partner kurz beim Aufkleben helfen lassen und Haut vorher gut mit Alkohol/Tuch entfetten.',
    formCue: 'Ellenbogen bewusst Richtung Hüfte ziehen (nicht mit den Händen reißen) — der EMG-Peak zeigt sofort echte Lat-Aktivierung.',
    svgType: 'lat',
  },
  {
    id: 'squat_quad',
    name: 'Kniebeugen / Beinstrecker',
    muscle: 'M. quadriceps (Vastus lateralis)',
    group: 'Beine',
    recommendedThreshold: 55,
    targetTempo: '2,5s tief • 0,5s Pause • 1s hoch',
    ra: 'Äußerer Oberschenkel, ca. 1/3 oberhalb der Kniescheibe seitlich',
    la: '2 cm schräg nach oben Richtung Hüfte',
    rl: 'Referenz: Kniescheibe (Patella) oder Schienbein-Knochen',
    contactTip: 'Vastus lateralis gibt beim Beintraining deutlich sauberere Peaks als der innere Oberschenkel und reibt weniger an der Hose.',
    formCue: 'Knie stabil über Zehenspitzen führen, kontrolliert abbremsen — vermeidet Knie-Überlastung und maximiert Spannung.',
    svgType: 'quad',
  },
  {
    id: 'calf_raise',
    name: 'Wadenheben',
    muscle: 'M. gastrocnemius medialis',
    group: 'Beine',
    recommendedThreshold: 50,
    targetTempo: '1s hoch • 1s Peak • 2s dehnen',
    ra: 'Höchster Punkt des inneren Wadenbauchs',
    la: '2 cm direkt darunter in Längsrichtung',
    rl: 'Referenz: Innenknöchel (Malleolus medialis)',
    contactTip: 'Kurz auf Zehenspitzen stellen, dickste Stelle der inneren Wade markieren und dort kleben.',
    formCue: 'Unten kurz dehnen (kein Federn aus der Achillessehne!), oben 1 Sekunde voll anspannen.',
    svgType: 'calf',
  },
  {
    id: 'forearm_curl',
    name: 'Unterarm-Curls / Griffkraft',
    muscle: 'M. flexor carpi radialis',
    group: 'Unterarme',
    recommendedThreshold: 45,
    targetTempo: '1s curlen • 0,5s halten • 1,5s ab',
    ra: 'Innenseite Unterarm, ca. 4 Finger unterhalb der Ellenbeuge',
    la: '2 cm Richtung Handgelenk entlang der Sehnenachse',
    rl: 'Referenz: Knöcherner Ellenbogen oder Handrücken-Knochen',
    contactTip: 'Perfekt für einen schnellen Sensor-Funktionstest: Kräftiges Faustballen liefert sofort extrem klare, wiederholbare Ausschläge!',
    formCue: 'Handgelenk kontrolliert und ohne Schwung beugen — ideal für Griffkraft-Training und schnelle Kalibrierungs-Checks.',
    svgType: 'forearm',
  },
];

/**
 * Erzeugt ein klares, modernes anatomisches Platzierungs-SVG für jede Übung.
 * Zeigt Muskelbauch, Faserrichtung, ROT (RA), GELB (LA) mit 2 cm Abstand & GRÜN (RL) auf Knochen.
 */
export function renderPlacementSvg(svgType) {
  const configs = {
    biceps: {
      title: 'Oberarm (Vorderseite)',
      bodyPath: 'M 76 16 L 128 16 L 136 125 L 128 195 L 80 195 L 70 125 Z',
      musclePath: 'M 86 42 Q 124 85 112 132 Q 82 128 86 42 Z',
      ra: [100, 74],
      la: [100, 104],
      rl: [78, 152],
      rlLabel: 'Ellenbogen',
      fiber: [100, 50, 100, 128],
    },
    triceps: {
      title: 'Oberarm (Rückseite)',
      bodyPath: 'M 76 16 L 128 16 L 134 125 L 126 195 L 82 195 L 72 125 Z',
      musclePath: 'M 84 44 Q 124 65 118 128 Q 84 122 84 44 Z',
      ra: [108, 72],
      la: [108, 102],
      rl: [98, 150],
      rlLabel: 'Olecranon',
      fiber: [108, 50, 108, 124],
    },
    chest: {
      title: 'Rechte Brust (weniger EKG!)',
      bodyPath: 'M 38 22 L 162 22 L 172 95 L 154 190 L 46 190 L 28 95 Z',
      musclePath: 'M 48 56 Q 94 52 96 106 Q 62 114 48 86 Z',
      ra: [66, 82],
      la: [84, 72],
      rl: [100, 42],
      rlLabel: 'Schlüsselbein',
      fiber: [54, 90, 92, 66],
    },
    shoulder: {
      title: 'Schulter (Seitenansicht)',
      bodyPath: 'M 65 20 Q 130 22 138 75 L 132 190 L 76 190 L 70 85 Z',
      musclePath: 'M 78 36 Q 128 52 116 108 Q 78 96 78 36 Z',
      ra: [102, 64],
      la: [102, 92],
      rl: [98, 32],
      rlLabel: 'Schulterdach',
      fiber: [102, 46, 102, 108],
    },
    lat: {
      title: 'Rücken (Rechter Lat)',
      bodyPath: 'M 36 20 L 164 20 L 156 188 L 44 188 Z',
      musclePath: 'M 108 64 Q 152 72 146 144 Q 108 134 108 64 Z',
      ra: [134, 94],
      la: [122, 118],
      rl: [100, 158],
      rlLabel: 'Wirbelsäule',
      fiber: [142, 78, 114, 134],
    },
    quad: {
      title: 'Oberschenkel (Vorder-/Außenseite)',
      bodyPath: 'M 66 14 L 138 14 L 130 150 L 122 194 L 82 194 L 72 150 Z',
      musclePath: 'M 74 36 Q 116 55 112 138 Q 76 130 74 36 Z',
      ra: [92, 74],
      la: [96, 104],
      rl: [102, 160],
      rlLabel: 'Kniescheibe',
      fiber: [88, 50, 100, 130],
    },
    calf: {
      title: 'Unterschenkel (Rückseite)',
      bodyPath: 'M 78 16 L 124 16 L 132 82 L 116 192 L 86 192 L 70 82 Z',
      musclePath: 'M 78 42 Q 112 58 106 116 Q 76 106 78 42 Z',
      ra: [92, 68],
      la: [92, 96],
      rl: [86, 168],
      rlLabel: 'Innenknöchel',
      fiber: [92, 48, 92, 114],
    },
    forearm: {
      title: 'Unterarm (Innenseite)',
      bodyPath: 'M 72 16 L 130 16 L 120 192 L 82 192 Z',
      musclePath: 'M 84 44 Q 118 68 108 130 Q 84 122 84 44 Z',
      ra: [98, 72],
      la: [98, 102],
      rl: [76, 36],
      rlLabel: 'Ellenbogen',
      fiber: [98, 52, 98, 126],
    },
  };

  const c = configs[svgType] || configs.biceps;
  return `
    <svg viewBox="0 0 200 208" class="placement-svg" role="img" aria-label="${c.title}">
      <rect x="0" y="0" width="200" height="208" rx="12" fill="#09101f" stroke="#1e293b"/>
      <!-- Körperkontur -->
      <path d="${c.bodyPath}" fill="#172033" stroke="#334155" stroke-width="1.8"/>
      <!-- Zielmuskel -->
      <path d="${c.musclePath}" fill="#10b981" fill-opacity="0.22" stroke="#10b981" stroke-width="1.6"/>
      <!-- Faserrichtung -->
      <line x1="${c.fiber[0]}" y1="${c.fiber[1]}" x2="${c.fiber[2]}" y2="${c.fiber[3]}" stroke="#34d399" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="4 3"/>
      <!-- Abstandslinie 2 cm -->
      <line x1="${c.ra[0]}" y1="${c.ra[1]}" x2="${c.la[0]}" y2="${c.la[1]}" stroke="#f8fafc" stroke-width="1.2" stroke-dasharray="2 2"/>
      <!-- RA Rot -->
      <circle cx="${c.ra[0]}" cy="${c.ra[1]}" r="9.5" fill="#f8fafc" stroke="#ef4444" stroke-width="3"/>
      <text x="${c.ra[0]}" y="${c.ra[1] + 3}" fill="#b91c1c" font-size="8" font-weight="800" text-anchor="middle">R</text>
      <!-- LA Gelb -->
      <circle cx="${c.la[0]}" cy="${c.la[1]}" r="9.5" fill="#f8fafc" stroke="#eab308" stroke-width="3"/>
      <text x="${c.la[0]}" y="${c.la[1] + 3}" fill="#a16207" font-size="8" font-weight="800" text-anchor="middle">G</text>
      <!-- RL Grün (Referenz auf Knochen) -->
      <circle cx="${c.rl[0]}" cy="${c.rl[1]}" r="9.5" fill="#f8fafc" stroke="#22c55e" stroke-width="3"/>
      <text x="${c.rl[0]}" y="${c.rl[1] + 3}" fill="#15803d" font-size="7.5" font-weight="800" text-anchor="middle">Ref</text>
      <text x="${Math.min(148, c.rl[0] + 15)}" y="${c.rl[1] + 4}" fill="#86efac" font-size="8.5" font-weight="600">${c.rlLabel}</text>
      <!-- Titel -->
      <text x="100" y="198" fill="#94a3b8" font-size="8.2" font-weight="600" text-anchor="middle">${c.title} • R↔G ≈ 2 cm</text>
    </svg>
  `;
}
