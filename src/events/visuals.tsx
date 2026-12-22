/** Gezeichnete Grafik der Rätsel: Asteroiden, Schiff, Ziel und Reaktoranzeige. */
import { E5_BONUS_KW, E5_LIMIT_KW, E5_START_KW } from '../game/content/flugZumMars'

const rand = (seed: number) => { const x = Math.sin(seed * 127.1) * 43758.5453; return x - Math.floor(x) }

/** Verläufe, die mehrere Zeichnungen teilen. Einmal je SVG einsetzen. */
export const MapDefs = () => (
  <defs>
    <radialGradient id="v-rock" cx=".34" cy=".28" r=".85"><stop offset="0" stopColor="#b3a493" /><stop offset=".5" stopColor="#6d6156" /><stop offset="1" stopColor="#292420" /></radialGradient>
    <radialGradient id="v-storm"><stop offset="0" stopColor="#c7a6ff" stopOpacity=".85" /><stop offset="1" stopColor="#7a45e6" stopOpacity=".42" /></radialGradient>
    <linearGradient id="v-hull" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8f9aa6" /><stop offset=".45" stopColor="#f3f6f9" /><stop offset="1" stopColor="#6f7a86" /></linearGradient>
    <linearGradient id="v-flame" x1="1" x2="0"><stop offset="0" stopColor="#fff0c8" /><stop offset=".45" stopColor="#ff9b3d" /><stop offset="1" stopColor="#ff5a1e" stopOpacity="0" /></linearGradient>
  </defs>
)

/** Rasterlinien und ferne Sterne der Karte. */
export function MapBase({ w, h }: { w: number; h: number }) {
  return (
    <g pointerEvents="none">
      {Array.from({ length: 70 }, (_, i) => <circle key={i} cx={rand(i + 1) * w} cy={rand(i + 90) * h} r={0.012 + rand(i + 40) * 0.022} fill="#cfe0f0" opacity={0.25 + rand(i + 7) * 0.5} />)}
      <path d={[...Array.from({ length: w - 1 }, (_, i) => `M${i + 1} 0V${h}`), ...Array.from({ length: h - 1 }, (_, i) => `M0 ${i + 1}H${w}`)].join('')} stroke="#5f86a8" strokeOpacity={0.24} strokeWidth={0.016} />
    </g>
  )
}

/** Brocken in einem Feld. Form und Drehung hängen von der Lage ab, damit keine zwei gleich aussehen. */
export function Rock({ x, y }: { x: number; y: number }) {
  const seed = x * 13 + y * 57 + 3
  const point = (cx: number, cy: number, r: number, k: number, n: number, s: number) => {
    const a = (k / n) * Math.PI * 2
    const q = r * (0.78 + rand(s + k * 3.7) * 0.34)
    return `${(cx + Math.cos(a) * q).toFixed(3)} ${(cy + Math.sin(a) * q).toFixed(3)}`
  }
  const shape = (cx: number, cy: number, r: number, s: number) => `M${Array.from({ length: 11 }, (_, k) => point(cx, cy, r, k, 11, s)).join('L')}Z`
  const cx = x + 0.47
  const cy = y + 0.5
  return (
    <g>
      <path d={shape(cx, cy, 0.38, seed)} fill="url(#v-rock)" stroke="#16120f" strokeWidth={0.02} strokeLinejoin="round" />
      {[0, 1, 2].map((i) => {
        const a = rand(seed + i * 9) * 6.3
        const d = 0.06 + rand(seed + i * 4) * 0.14
        const r = 0.035 + rand(seed + i * 6) * 0.05
        return <ellipse key={i} cx={cx + Math.cos(a) * d} cy={cy + Math.sin(a) * d} rx={r} ry={r * 0.8} fill="#2f2823" fillOpacity={0.7} stroke="#c4b5a3" strokeOpacity={0.35} strokeWidth={0.012} />
      })}
      <path d={shape(x + 0.83, y + 0.2, 0.08, seed + 50)} fill="url(#v-rock)" />
    </g>
  )
}

export const Goal = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x + 0.5} ${y + 0.5})`} fill="none" stroke="#6dffb0">
    <circle r={0.4} strokeWidth={0.035} strokeDasharray="0.16 0.1" />
    <circle r={0.24} strokeWidth={0.04} />
    <circle r={0.09} fill="#6dffb0" stroke="none" />
    <path d="M0 -.48V-.3M0 .3V.48M-.48 0H-.3M.3 0H.48" strokeWidth={0.04} />
  </g>
)

/** ARES 1 von der Seite, Nase nach rechts. */
export const ShipIcon = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x + 0.5} ${y + 0.5})`}>
    <circle r={0.47} fill="#f5b04c" fillOpacity={0.16} stroke="#f5b04c" strokeWidth={0.03} />
    <path d="M-.26 -.07L-.48 0L-.26 .07Z" fill="url(#v-flame)" />
    <path d="M-.27 -.1L-.2 -.25H-.08L.02 -.1M-.27 .1L-.2 .25H-.08L.02 .1M.14 -.1L.19 -.18H.25L.28 -.08M.14 .1L.19 .18H.25L.28 .08" fill="#2a3038" stroke="#8d98a4" strokeWidth={0.012} />
    <path d="M-.28 -.11H.16C.29 -.1 .38 -.05 .42 0C.38 .05 .29 .1 .16 .11H-.28Z" fill="url(#v-hull)" stroke="#1a1f26" strokeWidth={0.014} />
    <path d="M.17 -.06V.06M.22 -.055V.055" stroke="#ffb84d" strokeWidth={0.028} />
  </g>
)

export const Arrow = ({ turn }: { turn: number }) => (
  <svg viewBox="0 0 24 24" aria-hidden style={{ rotate: `${turn}deg` }}><path d="M12 3L20.5 13H15.4V21H8.6V13H3.5Z" fill="currentColor" /></svg>
)

/** Halbkreis-Anzeige der Reaktorlast mit Grenzwert und Bonusmarke. */
export function ReactorDial({ kw }: { kw: number }) {
  const at = (v: number, r: number) => {
    const a = Math.PI * (1 - Math.min(1, Math.max(0, v / E5_START_KW)))
    return [150 + Math.cos(a) * r, 150 - Math.sin(a) * r]
  }
  const arc = (from: number, to: number, r: number) => { const [x0, y0] = at(from, r); const [x1, y1] = at(to, r); return `M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}` }
  const tone = kw <= E5_BONUS_KW ? '#5be08a' : kw <= E5_LIMIT_KW ? '#f5b04c' : '#ff6b5e'
  const [nx, ny] = at(kw, 92)
  return (
    <svg className="dial" viewBox="0 0 300 172" aria-hidden>
      <defs><radialGradient id="v-core" cx=".5" cy="1" r="1"><stop offset="0" stopColor={tone} stopOpacity=".5" /><stop offset=".75" stopColor={tone} stopOpacity=".04" /></radialGradient></defs>
      <path d="M34 150A116 116 0 0 1 266 150Z" fill="url(#v-core)" />
      <path d={arc(0, E5_START_KW, 122)} fill="none" stroke="#000" strokeOpacity=".5" strokeWidth={20} />
      <path d={arc(0, E5_BONUS_KW, 122)} fill="none" stroke="#5be08a" strokeOpacity=".34" strokeWidth={14} />
      <path d={arc(E5_BONUS_KW, E5_LIMIT_KW, 122)} fill="none" stroke="#f5b04c" strokeOpacity=".34" strokeWidth={14} />
      <path d={arc(E5_LIMIT_KW, E5_START_KW, 122)} fill="none" stroke="#ff6b5e" strokeOpacity=".34" strokeWidth={14} />
      {kw > 0 && <path d={arc(0, kw, 122)} fill="none" stroke={tone} strokeWidth={14} style={{ filter: `drop-shadow(0 0 5px ${tone})` }} />}
      {[E5_BONUS_KW, E5_LIMIT_KW].map((v) => { const [a, b] = at(v, 110); const [c, d] = at(v, 134); const [tx, ty] = at(v, 146); return <g key={v}><path d={`M${a} ${b}L${c} ${d}`} stroke="#fff" strokeWidth={2.5} /><text x={tx} y={ty + 4} fill="#dbe5ee" fontSize={14} fontWeight={600} textAnchor="middle">{v}</text></g> })}
      <path d={`M150 150L${nx} ${ny}`} stroke="#f4f7fa" strokeWidth={4} strokeLinecap="round" />
      <circle cx={150} cy={150} r={9} fill="#c7d0d9" />
    </svg>
  )
}
