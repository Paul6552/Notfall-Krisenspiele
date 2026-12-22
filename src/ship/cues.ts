/** Zeitmarken der Filme in Sekunden. Bild, Musik und Geräusche richten sich nach denselben Werten. */

/** Countdown des Starts. */
export const COUNTDOWN = [8, 7, 6, 5, 4, 3, 2, 1]
export const COUNTDOWN_STEP = 1.4
export const countdownAt = (i: number) => 0.4 + i * COUNTDOWN_STEP
/** Zündung der Triebwerke. */
export const IGNITION = 11.6

/** Meteoriten kommen in Sicht, danach die Treffer. */
export const METEORS_AHEAD = 5.2
export const IMPACT_HITS = [12.6, 13.4, 14.1, 14.8, 15.3]

/** Einschlag in die Satellitenschüssel. */
export const DISH_HIT = 8.4

/** Ionensturm: Zoom auf die ARES 1, Schnitt in den Serverraum und Stromstoß. */
export const STORM_ZOOM = 8.6
export const STORM_INSIDE = 11.8
export const STORM_SURGE = 13.8

/** Aufsetzen auf dem Mars. */
export const TOUCHDOWN = 8.6

/** Überlastung: Die Last steigt von `FROM` bis zum Alarm. */
export const OVERLOAD_FROM = 5
export const OVERLOAD_ALARM = 13.5

/** Der Reaktor beruhigt sich zwischen diesen Sekunden. */
export const REACTOR_FROM = 1.5
export const REACTOR_CALM = 5.5

/** Rote Warnung auf der Brücke. */
export const BRIDGE_ALERT = 12
