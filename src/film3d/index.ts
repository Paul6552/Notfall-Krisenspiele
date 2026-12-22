/** Verzeichnis der 3D-Filme. */
import type { CutsceneScene } from '../game/types'
import type { FilmScene } from './engine'
import type { BuildContext } from './stage'

type Build = (ctx: BuildContext) => Promise<FilmScene>
export const FILMS: Record<CutsceneScene, Build> = {
  intro: (c) => import('./scenes/intro').then((m) => m.createIntro(c)),
  prep: (c) => import('./scenes/prep').then((m) => m.createPrep(c)),
  control: (c) => import('./scenes/control').then((m) => m.createControl(c)),
  launch: (c) => import('./scenes/launch').then((m) => m.createLaunch(c)),
  impact: (c) => import('./scenes/impact').then((m) => m.createImpact(c)),
  repair: (c) => import('./scenes/repair').then((m) => m.createRepair(c)),
  asteroids: (c) => import('./scenes/asteroids').then((m) => m.createAsteroids(c)),
  dish: (c) => import('./scenes/dish').then((m) => m.createDish(c)),
  signal: (c) => import('./scenes/signal').then((m) => m.createSignal(c)),
  restart: (c) => import('./scenes/restart').then((m) => m.createRestart(c)),
  failure: (c) => import('./scenes/failure').then((m) => m.createFailure(c)),
  storm: (c) => import('./scenes/storm').then((m) => m.createStorm(c)),
  overload: (c) => import('./scenes/overload').then((m) => m.createOverload(c)),
  reactor: (c) => import('./scenes/reactor').then((m) => m.createReactor(c)),
  bridge: (c) => import('./scenes/bridge').then((m) => m.createBridge(c)),
  landing: (c) => import('./scenes/landing').then((m) => m.createLanding(c)),
  credits: (c) => import('./scenes/credits').then((m) => m.createCredits(c)),
}
