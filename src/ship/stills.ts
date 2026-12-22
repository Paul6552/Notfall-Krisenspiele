/** Fertig gerenderte Bilder aus den Filmen, für Geräte ohne WebGL und bei reduzierter Bewegung. */
import intro1 from '../assets/standbilder/intro-1.webp'
import intro2 from '../assets/standbilder/intro-2.webp'
import prep1 from '../assets/standbilder/prep-1.webp'
import prep2 from '../assets/standbilder/prep-2.webp'
import prep3 from '../assets/standbilder/prep-3.webp'
import control1 from '../assets/standbilder/control-1.webp'
import control2 from '../assets/standbilder/control-2.webp'
import control3 from '../assets/standbilder/control-3.webp'
import launch1 from '../assets/standbilder/launch-1.webp'
import launch2 from '../assets/standbilder/launch-2.webp'
import launch3 from '../assets/standbilder/launch-3.webp'
import launch4 from '../assets/standbilder/launch-4.webp'
import impact1 from '../assets/standbilder/impact-1.webp'
import impact2 from '../assets/standbilder/impact-2.webp'
import impact3 from '../assets/standbilder/impact-3.webp'
import impact4 from '../assets/standbilder/impact-4.webp'
import repair1 from '../assets/standbilder/repair-1.webp'
import repair2 from '../assets/standbilder/repair-2.webp'
import repair3 from '../assets/standbilder/repair-3.webp'
import storm1 from '../assets/standbilder/storm-1.webp'
import storm2 from '../assets/standbilder/storm-2.webp'
import storm3 from '../assets/standbilder/storm-3.webp'
import storm4 from '../assets/standbilder/storm-4.webp'
import asteroids1 from '../assets/standbilder/asteroids-1.webp'
import asteroids2 from '../assets/standbilder/asteroids-2.webp'
import asteroids3 from '../assets/standbilder/asteroids-3.webp'
import dish1 from '../assets/standbilder/dish-1.webp'
import dish2 from '../assets/standbilder/dish-2.webp'
import dish3 from '../assets/standbilder/dish-3.webp'
import dish4 from '../assets/standbilder/dish-4.webp'
import signal1 from '../assets/standbilder/signal-1.webp'
import signal2 from '../assets/standbilder/signal-2.webp'
import overload1 from '../assets/standbilder/overload-1.webp'
import overload2 from '../assets/standbilder/overload-2.webp'
import overload3 from '../assets/standbilder/overload-3.webp'
import overload4 from '../assets/standbilder/overload-4.webp'
import reactor1 from '../assets/standbilder/reactor-1.webp'
import reactor2 from '../assets/standbilder/reactor-2.webp'
import restart1 from '../assets/standbilder/restart-1.webp'
import restart2 from '../assets/standbilder/restart-2.webp'
import bridge1 from '../assets/standbilder/bridge-1.webp'
import bridge2 from '../assets/standbilder/bridge-2.webp'
import bridge3 from '../assets/standbilder/bridge-3.webp'
import bridge4 from '../assets/standbilder/bridge-4.webp'
import landing1 from '../assets/standbilder/landing-1.webp'
import landing2 from '../assets/standbilder/landing-2.webp'
import landing3 from '../assets/standbilder/landing-3.webp'
import landing4 from '../assets/standbilder/landing-4.webp'
import failure1 from '../assets/standbilder/failure-1.webp'
import credits1 from '../assets/standbilder/credits-1.webp'
import type { CutsceneScene } from '../game/types'

/** Bild und Sekunde, ab der es zu sehen ist. */
export const STILLS: Record<CutsceneScene, readonly (readonly [at: number, src: string])[]> = {
  intro: [[0, intro1], [3.9, intro2]],
  prep: [[0, prep1], [3.3, prep2], [6.6, prep3]],
  control: [[0, control1], [5.7, control2], [10.7, control3]],
  launch: [[0, launch1], [11.6, launch2], [14.9, launch3], [18.3, launch4]],
  impact: [[0, impact1], [5.2, impact2], [12.6, impact3], [16, impact4]],
  repair: [[0, repair1], [3.2, repair2], [5.9, repair3]],
  storm: [[0, storm1], [4.2, storm2], [11.8, storm3], [13.8, storm4]],
  asteroids: [[0, asteroids1], [3.9, asteroids2], [7.4, asteroids3]],
  dish: [[0, dish1], [3.7, dish2], [8.4, dish3], [10.1, dish4]],
  signal: [[0, signal1], [4, signal2]],
  overload: [[0, overload1], [4.7, overload2], [9.2, overload3], [13.4, overload4]],
  reactor: [[0, reactor1], [5.4, reactor2]],
  restart: [[0, restart1], [4.3, restart2]],
  bridge: [[0, bridge1], [4.4, bridge2], [8.5, bridge3], [11.8, bridge4]],
  landing: [[0, landing1], [3.6, landing2], [7.2, landing3], [11.4, landing4]],
  failure: [[0, failure1]],
  credits: [[0, credits1]],
}
