/** Aufgenommene Musik und Geräuschspuren der Filme. Urheber und Lizenzen stehen in game/content/credits.ts und in der README. */
import fxAbspann from '../assets/ton/geraeusche-abspann.mp3'
import fxAsteroiden from '../assets/ton/geraeusche-asteroiden.mp3'
import fxBruecke from '../assets/ton/geraeusche-bruecke.mp3'
import fxEinschlag from '../assets/ton/geraeusche-einschlag.mp3'
import fxFlugkontrolle from '../assets/ton/geraeusche-flugkontrolle.mp3'
import fxFunk from '../assets/ton/geraeusche-funk.mp3'
import fxLandung from '../assets/ton/geraeusche-landung.mp3'
import fxNeustart from '../assets/ton/geraeusche-neustart.mp3'
import fxReaktor from '../assets/ton/geraeusche-reaktor.mp3'
import fxReparatur from '../assets/ton/geraeusche-reparatur.mp3'
import fxScheitern from '../assets/ton/geraeusche-scheitern.mp3'
import fxSchuessel from '../assets/ton/geraeusche-schuessel.mp3'
import fxStart from '../assets/ton/geraeusche-start.mp3'
import fxSturm from '../assets/ton/geraeusche-sturm.mp3'
import fxTitel from '../assets/ton/geraeusche-titel.mp3'
import fxUeberlastung from '../assets/ton/geraeusche-ueberlastung.mp3'
import fxVorbereitung from '../assets/ton/geraeusche-vorbereitung.mp3'
import musikAbspann from '../assets/ton/musik-abspann.mp3'
import musikAsteroiden from '../assets/ton/musik-asteroiden.mp3'
import musikBruecke from '../assets/ton/musik-bruecke.mp3'
import musikEinschlag from '../assets/ton/musik-einschlag.mp3'
import musikFunk from '../assets/ton/musik-funk.mp3'
import musikLandung from '../assets/ton/musik-landung.mp3'
import musikNeustart from '../assets/ton/musik-neustart.mp3'
import musikReaktor from '../assets/ton/musik-reaktor.mp3'
import musikReparatur from '../assets/ton/musik-reparatur.mp3'
import musikScheitern from '../assets/ton/musik-scheitern.mp3'
import musikSchuessel from '../assets/ton/musik-schuessel.mp3'
import musikStart from '../assets/ton/musik-start.mp3'
import musikSturm from '../assets/ton/musik-sturm.mp3'
import musikTitel from '../assets/ton/musik-titel.mp3'
import musikUeberlastung from '../assets/ton/musik-ueberlastung.mp3'
import musikWarten from '../assets/ton/musik-warten.mp3'
import type { CutsceneScene } from '../game/types'

interface Recording {
  music: string
  fx: string
  /** Stelle im Musikstück, an der dieser Film beginnt. Filme mit demselben Stück klingen durchgehend. */
  from?: number
}

/** Jede Spur beginnt mit dem Film. Schnitte und Höhepunkte liegen auf den Zeitmarken in cues.ts. */
export const RECORDINGS: Record<CutsceneScene, Recording> = {
  intro: { music: musikTitel, fx: fxTitel },
  prep: { music: musikTitel, fx: fxVorbereitung, from: 9 },
  control: { music: musikTitel, fx: fxFlugkontrolle, from: 19 },
  launch: { music: musikStart, fx: fxStart },
  impact: { music: musikEinschlag, fx: fxEinschlag },
  repair: { music: musikReparatur, fx: fxReparatur },
  storm: { music: musikSturm, fx: fxSturm },
  asteroids: { music: musikAsteroiden, fx: fxAsteroiden },
  dish: { music: musikSchuessel, fx: fxSchuessel },
  signal: { music: musikFunk, fx: fxFunk },
  overload: { music: musikUeberlastung, fx: fxUeberlastung },
  reactor: { music: musikReaktor, fx: fxReaktor },
  restart: { music: musikNeustart, fx: fxNeustart },
  bridge: { music: musikBruecke, fx: fxBruecke },
  landing: { music: musikLandung, fx: fxLandung },
  failure: { music: musikScheitern, fx: fxScheitern },
  credits: { music: musikAbspann, fx: fxAbspann },
}
export const WAITING_MUSIC = musikWarten
