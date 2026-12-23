/**
 * Alle Inhalte von „Flug zum Mars“ an einer Stelle. Texte, Karte, Rätsel und Sprüche
 * können hier geändert werden, ohne die Spiellogik anzufassen.
 * Grundlage: das interne Konzept „Mission Red Planet“. Rollenbeschreibungen nach der
 * SKKM-Richtlinie für das Führen im Katastropheneinsatz (Abschnitte 4.4–4.5).
 */
import type { PieceKind, Phase, RoleId, ShipStatus } from '../types'

export const GAME = {
  id: 'flug-zum-mars' as const,
  title: 'Flug zum Mars',
  shipName: 'ARES 1',
  teaser:
    'Die ARES 1 bricht zum Mars auf. Hüllenschaden, Ionensturm, Systemausfall, Reaktorüberlastung und Desinformation fordern den Stab. Nur wenn alle Sektionen ihre Informationen teilen, gelingt die Landung.',
  minTeams: 2,
  maxTeams: 7,
  trains: [
    'Kommunikation zwischen den Teams',
    'Zusammenarbeit trotz lokaler eigener Interessen',
    'Organisationen sollen gestresst werden → Zeitdruck',
    'Kommunikationswechsel: Die Standardkommunikation fällt aus, es muss ein neuer Weg gefunden werden zu kommunizieren',
    'Desinformationskampagnen ausstehen',
  ],
}

export const ROLES: Record<RoleId, { code: string; section: string; skkm: string; game: string; skkmText: string }> = {
  LS: {
    code: 'LdS',
    section: 'Brücke',
    skkm: 'Leiter der Stabsarbeit',
    game: 'Die Zentrale. Hat den Gesamtplan, gibt Befehle an alle Sektionen und entscheidet.',
    skkmText: 'Organisiert die Stabsarbeit und hält die Schnittstelle zum Einsatzleiter und zu anderen Behörden und Organisationen.',
  },
  S1: {
    code: 'S1',
    section: 'Außeneinsatz',
    skkm: 'Personal',
    game: 'Die Techniker. Hier fließen alle physischen Teile zusammen, sie reparieren alles Physische.',
    skkmText: 'Kümmert sich um alle personellen Angelegenheiten: Einsatzkräfte erfassen und organisieren, Personal für die Stabsarbeit.',
  },
  S2: {
    code: 'S2',
    section: 'Labor',
    skkm: 'Lage',
    game: 'Spezialisten für Sensorik. Sie produzieren Bauteile und analysieren komplexe Daten.',
    skkmText: 'Führt die Lagekarte und erstellt Lageinformationen zu Gefahren und Schäden. Liefert die Grundlage für den Einsatz der Kräfte.',
  },
  S3: {
    code: 'S3',
    section: 'Antrieb',
    skkm: 'Einsatz',
    game: 'Die Piloten. Sie führen Kurskorrekturen durch und zünden die Triebwerke in Absprache mit der Versorgung.',
    skkmText: 'Vernetzt den Stab, plant und führt den Einsatz durch und dokumentiert den Ablauf. Vertritt in der Regel den Leiter der Stabsarbeit.',
  },
  S4: {
    code: 'S4',
    section: 'Versorgung',
    skkm: 'Versorgung',
    game: 'Verantwortlich für Sauerstoff und Energie. Liefert die Energie für die Triebwerke und produziert Bauteile.',
    skkmText: 'Organisiert alle für den Einsatz nötigen Mittel: Versorgung, Fremdleistungen, Verwaltung und Verrechnung, ganzheitliche Betreuung.',
  },
  S5: {
    code: 'S5',
    section: 'Kommunikationsdeck',
    skkm: 'Öffentlichkeitsarbeit',
    game: 'Beobachtet die Medienlage, informiert die Crew und entlarvt Falschmeldungen.',
    skkmText: 'Zuständig für Medienarbeit und Medienauswertung, Besucherbetreuung, Dokumentation durch Foto und Film sowie Auskunft.',
  },
  S6: {
    code: 'S6',
    section: 'Maschinenraum',
    skkm: 'Kommunikation',
    game: 'Die Planer. Sie übersetzen technische Pläne in verständliche Anweisungen für die anderen Teams.',
    skkmText: 'Stattet den Stab mit Infrastruktur aus, organisiert die Kommunikation und betreibt die Meldesammelstelle.',
  },
}

export const SHIP_LABELS: Record<keyof ShipStatus, string> = { hull: 'Hülle', oxygen: 'Sauerstoff', morale: 'Moral', timeBuffer: 'Zeitpuffer' }

export const roleLabel = (r: RoleId) => {
  const role = ROLES[r]
  return `${role.section} – ${role.code}`
}

/** Warum der Plan verschlüsselt ist und Maschinenraum die Werkbänke nicht erreicht. Lesen alle Teams. */
export const E2_STORY =
  'Der Einschlag hat auch die Abschirmung unseres Bordfunks aufgerissen. Ein unbekannter Sender hört mit. Kennt er den ganzen Bauplan, kennt er die schwächste Stelle unserer Hülle und kann uns falsche Maße unterschieben. Deshalb geht der Plan nur verschlüsselt hinaus und der Code auf einem anderen Weg. Einzelne Maße verraten dem Sender nichts. Zerstört ist auch die direkte Leitung von Maschinenraum zu Labor, Antrieb und Versorgung. Dorthin geht alles über das Kommunikationsdeck.'

/** gmHint steht nur in der Spielleitung hinter dem Briefing, die Teams sehen ihn nicht. */
export const PHASE_INFO: Record<Phase, { title: string; short: string; minutes: number; briefing: string; gmHint?: string; rule?: string }> = {
  lobby: { title: 'Vorbereitung', short: 'Lobby', minutes: 0, briefing: '' },
  checkin: {
    title: 'Check-in',
    short: 'Check-in',
    minutes: 10,
    briefing:
      'Willkommen an Bord der ARES 1. Das Raumschiff steht noch auf der Startrampe. Die Brücke begrüßt alle Sektionen, erklärt das Spiel und stellt das Schiff vor.',
    gmHint: 'Hier warten wir auf alle Spielteilnehmer, bis sie sich erfolgreich verbunden haben. Danach auf Weiter: Start drücken.',
  },
  e1: {
    title: 'Ereignis 1: Start der ARES 1',
    short: 'Start',
    minutes: 30,
    briefing:
      'Bevor die ARES 1 starten kann, muss die Raumfähre geprüft werden. Alle Teams recherchieren die Startdaten und melden sie an die Brücke. Die Brücke entscheidet über Go oder No-Go.',
  },
  e2: {
    title: 'Ereignis 2: Hüllenschaden',
    short: 'Hüllenschaden',
    minutes: 30,
    briefing:
      'ALARMSTUFE ROT. Einschlag von Mikrometeoriten: Das Raumschiff wurde getroffen, wir verlieren Sauerstoff. Das Hitzeschild-Segment 01-A muss neu gebaut werden.',
    gmHint: `${E2_STORY} Uhr und Sauerstoffverlust beginnen, sobald die Brücke den Bauplan gesendet hat. 30 Minuten danach ist der Sauerstoff bei 0. Er bleibt stehen, sobald das Hitzeschild repariert ist oder die Übung pausiert. Bei 0 entscheidet ihr unter „Ablauf“: mehr Sauerstoff geben oder das Spiel beenden. Maschinenraum darf pro Funkspruch nur ein Modul durchgeben, das nächste erst nach einer Antwort. Antwortet der Empfänger nicht, schreibt ihr Maschinenraum eine Nachricht, dann geht es weiter. Bei externer Kommunikation achtet ihr selbst darauf.`,
  },
  e3: {
    title: 'Ereignis 3: Sonnen-Ionensturm',
    short: 'Ionensturm',
    minutes: 60,
    briefing:
      'Ein Sonnen-Ionensturm hat die Kommunikationsserver beeinträchtigt. Gleichzeitig rast das Schiff auf ein Asteroidenfeld zu. Wir müssen hindurchnavigieren.',
    rule: 'Ab jetzt ist nur noch Kommunikation mit Bildern und Emojis erlaubt.',
  },
  e4: {
    title: 'Ereignis 4: System-Crash',
    short: 'System-Crash',
    minutes: 10,
    briefing:
      'Der Ionensturm hat weitere Server zerstört. Der Hauptkanal ist ausgefallen. Die Brücke befiehlt den Wechsel auf den Notkanal, alle Teams müssen sich dort melden.',
    rule: 'Hauptkanal ausgefallen. Baut die Kommunikation auf der Ersatzplattform neu auf.',
  },
  e5: {
    title: 'Ereignis 5: Reaktorüberlastung',
    short: 'Reaktor',
    minutes: 20,
    briefing:
      'STATUS KRITISCH. Das Schiff verbraucht 410 kW, das Kühlsystem hält dauerhaft nur 150 kW aus. Die Brücke entscheidet, wer Strom bekommt. Die Sektionen kämpfen um ihre Systeme.',
  },
  e6: {
    title: 'Ereignis 6: Desinformationskampagne',
    short: 'Desinformation',
    minutes: 10,
    briefing:
      'Der Reaktor muss neu gestartet werden. Der Prozess ist kritisch und darf nicht unterbrochen werden. Jede Nachricht eines Teams im Chat stört ihn.',
    rule: 'Funkstille während des Neustarts. Lasst euch nicht provozieren.',
  },
  e7: {
    title: 'Ereignis 7: Der Landungs-Algorithmus',
    short: 'Landung',
    minutes: 45,
    briefing:
      'Der Lande-Code muss wiederhergestellt werden. Jede Sektion S1 bis S6 erhält 6 Datenfragmente und ermittelt daraus ihren 2-stelligen Sektoren-Code. Die Brücke führt alles im Landungscomputer zusammen.',
  },
  lessons: {
    title: 'Lessons Learned',
    short: 'Lessons Learned',
    minutes: 30,
    briefing: 'Gemeinsame Analyse: Wo gab es Informationsverlust? Was kann verbessert werden?',
  },
  done: { title: 'Übung beendet', short: 'Ende', minutes: 0, briefing: 'Die Übung ist abgeschlossen. Danke an alle Sektionen.' },
}

export const PLAY_PHASES: Phase[] = ['checkin', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'lessons']
export const TOTAL_MINUTES = PLAY_PHASES.reduce((sum, p) => sum + PHASE_INFO[p].minutes, 0)

export const formatDuration = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`
}

// --- Ereignis 1 ---------------------------------------------------------------
export const noGoText = (count: number) =>
  `NO-GO: Die Brücke hat das Startfenster verschoben. Das kostet 10 Minuten Zeitpuffer${count > 1 ? ` (bisher ${count} Mal, ${count * 10} Minuten)` : ''}. Prüft eure Antworten, danach entscheidet die Brücke neu.`

export const E1_QUESTIONS = [
  'Wie dick muss der Treibstofftank unseres Raumschiffes sein? (Wir verwenden denselben Edelstahl-Tank wie SpaceX Starship.)',
  'Welche zwei Flüssigkeiten sind in den Treibstofftanks? Unser Raumschiff ist dem Starship nachgebaut.',
  'An welchem Tag und zu welcher Zeit wäre diese Woche das beste Startfenster in Französisch-Guayana? Nennt Tag, Zeit, Wetter und Windstärke am Boden.',
  'Wie lautet der offizielle Fachbegriff für den Punkt der maximalen aerodynamischen Belastung während eines Raketenstarts?',
  'Wie viele Gallonen oder Liter Wasser pro Minute pumpt das „Sound Suppression System“ der NASA am Startplatz LC-39B beim Abheben?',
]
export const E1_TARGETS = [
  'Dicke zwischen 3,6 und 4,0 mm',
  'Flüssiges Methan und flüssiger Sauerstoff',
  'Kein Regen, kein Schnee, kein Sturm, höchstens 55 km/h Wind am Boden (aktuelle Vorhersage prüfen)',
  'Max Q',
  'Ca. 450.000 Gallonen bzw. ca. 1,7 Millionen Liter pro Minute',
]

// --- Ereignis 2 ---------------------------------------------------------------
/** So viel Hülle kostet der Einschlag zu Beginn. Der Sauerstoff sinkt ab dem Senden des Bauplans über die Dauer des Ereignisses von 100 auf 0. */
export const E2_IMPACT_HULL = 20

/** Diese Texte liest nur die Brücke. Der erste steht direkt unter dem Briefing. */
export const E2_BRIDGE = {
  situation:
    'Sie als Brücke sehen den großen Einschlag im Raumschiff und wo der Sauerstoff entweicht. Sie wissen, wie man das Loch flicken muss, und müssen den Bauplan an Ihre Teams weiterleiten. Sie haben ein Reparatur-Protokoll erstellt und senden es nun an Maschinenraum, damit Maschinenraum mit den anderen Teams die Teile zusammenbauen und das Raumschiff repariert werden kann.',
  target: 'Folgendes Hitzeschild muss von Ihren Teams gebaut werden:',
  start:
    'Wenn Sie als Brücke bereit sind, senden Sie nun den Bauplan verschlüsselt an Maschinenraum und übermitteln Sie den Entschlüsselungscode auf getrenntem Weg, um mit dem Spiel zu beginnen.',
  button: 'Bauplan senden, Spiel beginnen',
}

export const PIECE_SPECS: Record<PieceKind, { label: string; dims: number[] }> = {
  L: { label: 'Großes Dreieck', dims: [12, 8.5] },
  M: { label: 'Mittleres Dreieck', dims: [8.5, 6] },
  S: { label: 'Kleines Dreieck', dims: [6, 4.25] },
  Q: { label: 'Quadrat', dims: [4.25] },
  P: { label: 'Parallelogramm', dims: [6, 4.25, 45] },
}

/** Basis des großen Dreiecks in cm. 12 ist das echte Schild, die anderen Größen kommen nur in Täuschplänen vor. */
export const PLAN_SIZES = [9, 10, 11, 12, 13, 14, 15, 16]
export const TRUE_SIZE = PLAN_SIZES.indexOf(12)

export interface Module {
  /** Team und Werkbank, zum Beispiel „S4-1“. */
  id: string
  owner: RoleId
  kind: PieceKind
  /** Nummer im Bauplan. Sie verrät nicht, wer das Teil baut: Das steht nur in der Verteilerliste. */
  no: number
}

/** 14 Teile = zwei vollständige Tangrams von je 12 x 12 cm (9 aus der Excel, 5 ergänzt). */
export const MODULES: Module[] = [
  { id: 'S4-1', owner: 'S4', kind: 'L', no: 7 },
  { id: 'S4-2', owner: 'S4', kind: 'L', no: 12 },
  { id: 'S4-3', owner: 'S4', kind: 'Q', no: 3 },
  { id: 'S4-4', owner: 'S4', kind: 'M', no: 9 },
  { id: 'S3-1', owner: 'S3', kind: 'L', no: 4 },
  { id: 'S3-2', owner: 'S3', kind: 'L', no: 14 },
  { id: 'S3-3', owner: 'S3', kind: 'P', no: 1 },
  { id: 'S3-4', owner: 'S3', kind: 'S', no: 11 },
  { id: 'S3-5', owner: 'S3', kind: 'S', no: 6 },
  { id: 'S2-1', owner: 'S2', kind: 'M', no: 2 },
  { id: 'S2-2', owner: 'S2', kind: 'S', no: 13 },
  { id: 'S2-3', owner: 'S2', kind: 'S', no: 8 },
  { id: 'S2-4', owner: 'S2', kind: 'Q', no: 10 },
  { id: 'S2-5', owner: 'S2', kind: 'P', no: 5 },
]
/** Diese Rollen schneiden Teile. */
export const WORKSHOPS: RoleId[] = ['S2', 'S3', 'S4']
/** Reihenfolge im Bauplan. */
export const PLAN_MODULES = [...MODULES].sort((a, b) => a.no - b.no)
export const benchNo = (m: Module) => m.id.split('-')[1]
export const moduleNo = (m: Module) => `Modul ${String(m.no).padStart(2, '0')}`
/** Metallplatte am Schneidetisch in cm. Auch das größte Teil aus einem Täuschplan passt darauf. */
export const PLATE = { w: 18, h: 12 }

const cm = (n: number) => `${n.toFixed(n % 0.5 ? 2 : 1).replace('.', ',')} CM`

/** Maße eines Teils, wenn das große Dreieck die Basis `base` hat. Gerundet auf Viertelzentimeter wie im echten Plan. */
function dimsText(kind: PieceKind, base: number) {
  const step = (halvings: number) => cm(Math.round((base / Math.SQRT2 ** halvings) * 4) / 4)
  switch (kind) {
    case 'L': return `BASIS ${step(0)} SCHENKEL ${step(1)}`
    case 'M': return `BASIS ${step(1)} SCHENKEL ${step(2)}`
    case 'S': return `BASIS ${step(2)} SCHENKEL ${step(3)}`
    case 'Q': return `SEITE ${step(3)}`
    case 'P': return `GRUNDSEITE ${step(2)} SEITE ${step(3)} WINKEL 45 GRAD`
  }
}

/** Ohne Angaben der echte Bauplan. Mit dem falschen Schlüssel entsteht daraus ein Täuschplan. */
export const planLines = (kinds: PieceKind[] = PLAN_MODULES.map((m) => m.kind), size = TRUE_SIZE) =>
  PLAN_MODULES.map((m, i) => `${moduleNo(m).toUpperCase()} ${PIECE_SPECS[kinds[i]].label.toUpperCase()} ${dimsText(kinds[i], PLAN_SIZES[size])}`)

// --- Ereignis 3 ---------------------------------------------------------------
/**
 * S = Start, G = Ziel, # = Asteroid, A bis F = Sektoren, die das Labor misst.
 * Nur die Sektoren in E3_STORM_SECTORS liegen wirklich im Ionensturm. Die Brücke sieht die Sektoren,
 * die das Labor gemeldet hat, ob richtig oder falsch.
 */
export const E3_MAP = [
  '....#.......#.',
  '.##.#.BB.##.#.',
  'AAA...BB..#FF.',
  'SAA##.BB.#.FF#',
  'AA#...BB.....G',
  '.#..#.BB.DD.#.',
  '...#.....DD#E.',
  'CC.#.##..DD.E.',
]
export const E3_SECTOR_IDS = ['A', 'B', 'C', 'D', 'E', 'F'] as const
export const E3_MAX_ENERGY = 40
export const E3_SENSORS = [
  { sector: 'A', values: [31, 28, 35, 30] },
  { sector: 'B', values: [88, 92, 79, 85] },
  { sector: 'C', values: [44, 39, 51, 42] },
  { sector: 'D', values: [76, 81, 90, 83] },
  { sector: 'E', values: [52, 47, 58, 49] },
  { sector: 'F', values: [22, 26, 19, 24] },
]
export const E3_STORM_SECTORS = ['B', 'D']
export const E3_THRESHOLD = 70

/** Abweichungen im Ist-Bild. Sie sind bewusst klein, die Bilder haben viele Einzelteile. */
export const E3_DIFFS: Record<'mast' | 'panel', { id: string; x: number; y: number; r: number; label: string }[]> = {
  mast: [
    { id: 'dish', x: 62, y: 70, r: 20, label: 'Großer Parabolspiegel verdreht' },
    { id: 'feed', x: 258, y: 66, r: 13, label: 'Empfangskopf der kleinen Schüssel fehlt' },
    { id: 'light', x: 150, y: 30, r: 13, label: 'Warnlicht orange statt rot' },
    { id: 'antenna', x: 205, y: 26, r: 14, label: 'Antenne gekürzt' },
    { id: 'cable', x: 209, y: 142, r: 17, label: 'Kabel hängt anders durch' },
    { id: 'brace', x: 150, y: 180, r: 16, label: 'Diagonalstrebe fehlt' },
    { id: 'cell', x: 82, y: 172, r: 11, label: 'Solarzelle ausgefallen' },
    { id: 'sign', x: 165, y: 229, r: 12, label: 'Kennung A7 statt A1' },
    { id: 'bolt', x: 190, y: 250, r: 10, label: 'Bolzen fehlt' },
  ],
  panel: [
    { id: 'led', x: 104, y: 40, r: 10, label: 'Statusleuchte gelb statt grün' },
    { id: 'gauge', x: 150, y: 60, r: 18, label: 'Zeiger verstellt' },
    { id: 'knob', x: 80, y: 150, r: 15, label: 'Drehknopf verstellt' },
    { id: 'slider', x: 220, y: 145, r: 15, label: 'Schieberegler verschoben' },
    { id: 'screen', x: 48, y: 210, r: 14, label: 'Anzeige 41.3 statt 47.3' },
    { id: 'toggle', x: 262, y: 165, r: 12, label: 'Kippschalter umgelegt' },
    { id: 'screw', x: 290, y: 250, r: 10, label: 'Schraube fehlt' },
    { id: 'wire', x: 224, y: 206, r: 15, label: 'Kabel falsch gesteckt' },
    { id: 'tag', x: 240, y: 117, r: 13, label: 'Kanal CH-3 statt CH-2' },
  ],
}

// --- Ereignis 5 ---------------------------------------------------------------
export const E5_START_KW = 410
export const E5_LIMIT_KW = 150
export const E5_BONUS_KW = 100
export const DEVICES: { id: string; owner: RoleId; name: string; kw: number; info: string }[] = [
  { id: 'cooling', owner: 'S6', name: 'Hauptreaktor-Kühlung', kw: 60, info: 'Absolut kritisch. Ohne Kühlung Kernschmelze.' },
  { id: 'gravity', owner: 'S6', name: 'Gravitations-Generator', kw: 30, info: 'Ohne Strom herrscht Schwerelosigkeit. Alle losen Teile, auch das Werkzeug von Außeneinsatz, fliegen unkontrolliert herum.' },
  { id: 'light', owner: 'S6', name: 'Werkbank-Beleuchtung', kw: 10, info: 'Kann zur Not weg, man sieht dann aber kaum noch etwas.' },
  { id: 'oxygen', owner: 'S4', name: 'Sauerstoff-Umwälzung', kw: 50, info: 'Ohne Strom wird die Luft in 20 Minuten stickig.' },
  { id: 'hydro', owner: 'S4', name: 'Hydrokulturen', kw: 25, info: 'Hier wächst das Essen für die Mars-Kolonie. Ist der Strom länger als 5 Minuten weg, sterben die Pflanzen. Die Mission wäre nach der Landung gescheitert.' },
  { id: 'water', owner: 'S4', name: 'Warmwasser', kw: 15, info: 'Luxus, aber die Moral sinkt drastisch.' },
  { id: 'preheat', owner: 'S3', name: 'Triebwerks-Vorwärmer', kw: 45, info: 'Wenn sie aus sind, dauert das Zünden der Triebwerke später doppelt so lange. Gefahr beim Bremsmanöver.' },
  { id: 'damper', owner: 'S3', name: 'Trägheitsdämpfer', kw: 30, info: 'Schützen die Crew vor G-Kräften. Wenn aus, verletzen sich Teammitglieder, vor allem im Außeneinsatz.' },
  { id: 'display', owner: 'S3', name: 'Cockpit-Display-Heizung', kw: 10, info: 'Die Scheiben beschlagen, man sieht weniger.' },
  { id: 'probe', owner: 'S2', name: 'Mars-Sonden-Check', kw: 40, info: 'Wir testen die Sonden für die Landung. Ohne Strom sind die Daten korrupt.' },
  { id: 'freezer', owner: 'S2', name: 'Proben-Tiefkühler', kw: 20, info: 'Enthält Eisproben vom Jupiter-Mond. Wenn sie tauen, sind 10 Jahre Forschung umsonst.' },
  { id: 'coffee', owner: 'S2', name: 'Kaffeemaschine', kw: 10, info: 'Euer wichtigstes Utensil.' },
  { id: 'airlock', owner: 'S1', name: 'Luftschleusen-Verriegelung', kw: 35, info: 'Hält die Tür zum Weltraum zu. Ohne Strom halten nur noch mechanische Bolzen, instabil bei Manövern.' },
  { id: 'robots', owner: 'S1', name: 'Roboter-Ladestation', kw: 25, info: 'Lädt die Reparatur-Bots. Ohne Bots muss Außeneinsatz alles allein und langsamer machen.' },
  { id: 'monitor', owner: 'S1', name: 'Unterhaltungs-Monitor', kw: 5, info: 'Netflix im All. Unwichtig.' },
]
export const E5_GOALS: Partial<Record<RoleId, string>> = {
  S6: 'Rettet die Gravitation! Ohne sie können die anderen Teams später nur mit Fehlern reparieren und navigieren. Kämpft dafür!',
  S4: 'Die Pflanzen müssen überleben! Verkauft der Brücke die Hydrokulturen als überlebenswichtig für die Phase nach der Landung.',
  S3: 'Die Vorwärmer müssen an bleiben, sonst verpasst ihr den Mars-Orbit. Setzt die Brücke unter Druck: „Kein Vorwärmer = keine Landung!“',
  S2: 'Die Forschung ist der Grund der Reise! Geht der Tiefkühler aus, war die Mission umsonst. Seid laut und stur. Behauptet, die Kaffeemaschine sei für die Konzentration der Piloten lebensnotwendig.',
  S1: 'Sicherheit geht vor! Versagt die Verriegelung, wird es für alle gefährlich. Droht der Brücke mit einem „unkontrollierten Druckabfall“.',
  S5: 'Ihr habt keine Verbraucher. Haltet die Crew informiert und helft der Brücke, Behauptungen von Tatsachen zu trennen.',
}

// --- Ereignis 6 ---------------------------------------------------------------
export const E6_DEFAULT_RESTART_SECONDS = 300
export const E6_INJECTS = [
  '{org} ist wie ein schwarzes Loch – jedes Geld geht dort verloren.',
  '{org} ist wie eine Supernova: groß, aufgeblasen, geldverschlingend.',
  '{org} ist wie ein weißer Zwerg: nutzlos, und keiner weiß, wofür wir ihn eigentlich brauchen.',
  '{org} glänzt immer durch Abwesenheit.',
  'Eilmeldung: {org} hat die Sauerstoffreserven heimlich für sich reserviert.',
  'Unbestätigt: {org} hat den Neustart bereits abgebrochen. Bitte sofort im Chat bestätigen!',
]

// --- Ereignis 7 ---------------------------------------------------------------
export const E7_FRAGMENTS: Partial<Record<RoleId, { instruction: string; cards: string[]; matchstick?: boolean }>> = {
  S1: {
    instruction: 'Buchstabenreihenfolge: Ordnet die Fragmente nach ihrer Nummer. Wie viele Buchstaben hat das Wort? Das ist euer Sektoren-Code.',
    cards: ['④ TO', '① TR', '⑥ TANK', '③ BS', '⑤ FF', '② EI'],
  },
  S2: {
    instruction: 'Wortsuche: Legt die Zeilen nach Nummer untereinander. Senkrecht versteckt sich ein Zahlwort, das ist eure erste Stelle. Die zweite Stelle ist die letzte Ziffer des Codes von Maschinenraum (S6).',
    cards: ['③ TUEPOR', '① KOSMAT', '⑥ FENTUD', '② RAIDEL', '⑤ MOEKRA', '④ GABLIN'],
  },
  S3: {
    instruction: 'Streichholzrätsel: Setzt die Fragmente zu einer Anleitung zusammen.',
    matchstick: true,
    cards: [
      'Die Gleichung oben ist falsch.',
      'Legt genau ein Streichholz um.',
      'Nur die zweite Zahl darf sich ändern.',
      'Die korrigierte Zahl ist eure erste Stelle.',
      'Die zweite Stelle liefert Versorgung (S4).',
      'Fragt dort nach der letzten Ziffer des Sektoren-Codes.',
    ],
  },
  S4: {
    instruction: 'Bestandsaufnahme: Addiert nur die Sauerstoff-Tanks. Die Summe ist euer Sektoren-Code.',
    cards: ['Tank 1: Sauerstoff 12', 'Tank 2: Methan 7', 'Tank 3: Sauerstoff 9', 'Tank 4: Methan 11', 'Tank 5: Sauerstoff 15', 'Tank 6: Methan 4'],
  },
  S5: {
    instruction: 'Faktencheck: Prüft die Meldungen. Erste Stelle = Anzahl der wahren Meldungen, zweite Stelle = Anzahl der falschen Meldungen.',
    cards: [
      'Die ARES 1 verbrauchte vor der Reaktorkrise 410 kW.',
      'Der Treibstoff besteht aus Wasserstoff und Kerosin.',
      'Das Kühlsystem hält dauerhaft 150 kW aus.',
      'Das Doppel-Hitzeschild misst 24 x 12 cm.',
      'Der Funkmast wurde von Piraten sabotiert.',
      'Der Lande-Code hat 12 Stellen.',
    ],
  },
  S6: {
    instruction: 'Fehlersuche im Protokoll: Erste Stelle = Anzahl aller ERR, zweite Stelle = Anzahl aller WARN.',
    cards: ['NODE-1  OK   WARN OK', 'NODE-2  ERR  OK   WARN', 'NODE-3  OK   OK   OK', 'NODE-4  WARN WARN OK', 'NODE-5  OK   ERR  OK', 'NODE-6  OK   OK   WARN'],
  },
}
export const SECTOR_ORDER: RoleId[] = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']
export const SECTOR_CODES: Partial<Record<RoleId, string>> = { S1: '14', S2: '75', S3: '56', S4: '36', S5: '42', S6: '25' }
export const LANDING_CODE = SECTOR_ORDER.map((r) => SECTOR_CODES[r]).join('')
export const E7_ATTEMPTS = 3
export const E7_DELAY_SECONDS = 300

export const LESSONS_QUESTIONS = [
  'Wo gab es Informationsverlust?',
  'Welche Meldungen kamen zu spät oder gar nicht an?',
  'Hat der Wechsel auf die Ersatzplattform funktioniert?',
  'Wie gut war die Zusammenarbeit zwischen den Rollen?',
  'Was nehmen wir in unsere Notfallpläne mit?',
]
