/** Texte und Abläufe der Filme zwischen den Ereignissen. Der Ausgang hängt vom Spielverlauf ab. */
import type { Cutscene, CutsceneScene, GameState, Phase } from '../types'

const SECONDS: Record<CutsceneScene, number> = {
  intro: 9, prep: 10, control: 16, launch: 24, impact: 21, repair: 11, storm: 26, asteroids: 12, dish: 14, signal: 10, overload: 20, reactor: 11, restart: 11, bridge: 18, landing: 22, failure: 9, credits: 24,
}

type Script = Pick<Cutscene, 'scene' | 'title' | 'subtitle' | 'tone' | 'kw'>

function script(from: Phase, s: GameState, kw: number): Script | null {
  if (from === 'lessons') return null
  if (s.failure) return { scene: 'failure', title: 'Mission in Gefahr', subtitle: s.failure, tone: 'bad' }
  switch (from) {
    // Der Titelfilm läuft erst nach dem Check-in. Beim Start in den Check-in sind oft noch nicht alle eingeloggt.
    case 'checkin':
      return INTRO
    case 'e1':
      // Verspätet ist der Start nur, wenn die Brücke das Startfenster per NO-GO verschoben hat.
      return s.e1.noGos
        ? { scene: 'launch', title: 'Gestartet mit Verspätung', subtitle: `Die Brücke hat das Startfenster ${s.e1.noGos === 1 ? 'einmal' : `${s.e1.noGos}-mal`} verschoben. Die ARES 1 ist jetzt unterwegs.`, tone: 'warn' }
        : { scene: 'launch', title: 'Erfolgreich gestartet', subtitle: 'Die ARES 1 ist auf dem Weg zum Mars.', tone: 'good' }
    case 'e2':
      return s.e2.repaired
        ? { scene: 'repair', title: 'Hülle repariert', subtitle: 'Das Hitzeschild sitzt. Gute Teamarbeit!', tone: 'good' }
        : { scene: 'repair', title: 'Hülle notdürftig geflickt', subtitle: 'Das Hitzeschild hält vorerst, aber wir haben Sauerstoff verloren.', tone: 'warn' }
    case 'e3': {
      if (!s.e3.arrived) return { scene: 'asteroids', title: 'Durchgeschlagen', subtitle: 'Die ARES 1 hat schwere Treffer eingesteckt.', tone: 'warn' }
      const hits = s.e3.collisions
      return hits === 0
        ? { scene: 'asteroids', title: 'Asteroidenfeld durchquert', subtitle: 'Ohne einen einzigen Kratzer. Meisterhaft navigiert!', tone: 'good' }
        : { scene: 'asteroids', title: 'Asteroidenfeld durchquert', subtitle: `${hits} ${hits === 1 ? 'Kollision' : 'Kollisionen'}, aber wir sind durch.`, tone: 'good' }
    }
    case 'e4':
      return { scene: 'signal', title: 'Funkkontakt wiederhergestellt', subtitle: 'Der Notkanal steht. Die Crew spricht wieder miteinander.', tone: 'good' }
    case 'e5':
      return { scene: 'reactor', title: 'Reaktor stabilisiert', subtitle: `Dauerlast ${kw} kW. Die ARES 1 ist gerettet.`, tone: 'good', kw }
    case 'e6':
      return s.e6.done
        ? { scene: 'restart', title: 'Reaktor wieder online', subtitle: 'Der Mars kommt in Sicht!', tone: 'good' }
        : { scene: 'restart', title: 'Reaktor im Notbetrieb', subtitle: 'Es reicht gerade so. Der Mars kommt in Sicht.', tone: 'warn' }
    case 'e7':
      return { scene: 'landing', title: 'Touchdown!', subtitle: 'Die ARES 1 ist sicher auf dem Mars gelandet.', tone: 'good' }
    default:
      return null
  }
}

const INTRO: Script = { scene: 'intro', title: 'Mission Red Planet', subtitle: 'Flug zum Mars', tone: 'good' }

const CREDITS: Script = { scene: 'credits', title: 'Mission Red Planet', subtitle: 'Danke an alle Sektionen!', tone: 'good' }

const FOLLOW_UPS: Partial<Record<CutsceneScene, Script>> = {
  intro: { scene: 'prep', title: 'Startvorbereitung läuft', subtitle: 'Die ARES 1 wird betankt. Alle Sektionen an ihre Plätze!', tone: 'good' },
  prep: { scene: 'control', title: 'GO oder NO-GO?', subtitle: 'Leiter der Brücke: Meldet das Ergebnis der letzten Überprüfung an die Flugkontrolle.', tone: 'warn' },
  launch: { scene: 'impact', title: 'WIR SIND GETROFFEN – HÜLLENSCHADEN', subtitle: 'Wir brauchen umgehend Reparatur!', tone: 'bad' },
  signal: { scene: 'overload', title: 'Atomreaktor kurz vor der Explosion!', subtitle: 'Stromverbrauch muss sofort reduziert werden', tone: 'bad' },
  restart: { scene: 'bridge', title: 'Wir können ohne den richtigen Algorithmus nicht landen', subtitle: 'Wir brauchen diesen schnell, damit wir nicht auf dem Mars zerschellen!', tone: 'bad' },
  repair: { scene: 'storm', title: 'Sonnen-Ionensturm!', subtitle: 'Der Sturm hat die Kommunikationsserver beschädigt, nur Emojis kommen noch durch. Wir brauchen alle Teams für das Meteoritenfeld.', tone: 'bad' },
  landing: CREDITS,
  asteroids: { scene: 'dish', title: 'Kommunikationskanal ausgefallen', subtitle: 'Die Satellitenschüssel ist zerstört.', tone: 'bad' },
}

const FIRST_AFTER: Partial<Record<Phase, CutsceneScene>> = { checkin: 'intro', e1: 'launch', e2: 'repair', e3: 'asteroids', e4: 'signal', e5: 'reactor', e6: 'restart', e7: 'landing' }
/** Welcher Film kommt vermutlich als Nächstes? So kann ihn die Anzeige im Voraus laden. */
export const upcomingScene = (phase: Phase, running: CutsceneScene | null) => (running ? FOLLOW_UPS[running]?.scene : FIRST_AFTER[phase]) ?? null

/** Manche Filme ziehen nach der Freigabe einen zweiten nach sich. Der Abspann folgt auch auf eine gescheiterte Landung. */
export function followUpCutscene(c: Cutscene, at: number, phase: Phase): Cutscene | null {
  const next = c.scene === 'failure' && phase === 'lessons' ? CREDITS : FOLLOW_UPS[c.scene]
  return next ? { ...next, id: c.id + 1, at, seconds: SECONDS[next.scene], released: false } : null
}

export function cutsceneFor(from: Phase, s: GameState, kw: number, at: number, id: number): Cutscene | null {
  const part = script(from, s, kw)
  return part && { ...part, id, at, seconds: SECONDS[part.scene], released: false }
}
