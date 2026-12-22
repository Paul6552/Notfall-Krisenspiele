import { placeOf } from '../app/backdrop'
import type { Place } from '../app/backdrop'
import skyEarth from '../assets/schiff/raum-erde.webp'
import skyMars from '../assets/schiff/raum-mars.webp'
import skySpace from '../assets/schiff/raum-all.webp'
import tail from '../assets/schiff/heck.webp'
import nose from '../assets/schiff/nase.webp'
import skin from '../assets/schiff/rumpf.webp'
import { GAME, ROLES, roleLabel } from '../game/content/flugZumMars'
import { ROLE_IDS } from '../game/types'
import type { Phase, RoleId } from '../game/types'

interface RoomTeam {
  id: string
  name: string
  online: boolean
}

const SKY: Record<Place, string> = { earth: skyEarth, space: skySpace, mars: skyMars }

/** Die ARES 1 mit den Räumen der Teams. Nase, Rumpf und Heck stammen aus demselben 3D-Modell wie die Filme. */
export function ShipScene(props: {
  teams: RoomTeam[]
  teamCount: number
  roleOwner: Record<RoleId, string | null>
  phase: Phase
  me?: string
  ignition?: boolean
  landed?: boolean
  alert?: boolean
}) {
  const { teams, teamCount, roleOwner, phase, me, ignition, landed, alert } = props
  const place = placeOf(phase)
  const empty = Math.max(0, teamCount - teams.length)
  const flying = place !== 'earth' && !landed && phase !== 'lessons' && phase !== 'done'
  return (
    <div className={`scene scene-${place} ${alert ? 'alert' : ''}`} style={{ backgroundImage: `url("${SKY[place]}")` }} role="img" aria-label={`Raumschiff ${GAME.shipName} mit ${teamCount} Räumen`}>
      <div className={teamCount > 4 ? 'rocket slim' : 'rocket'}>
        <img src={nose} alt="" />
        <div className="hull" style={{ backgroundImage: `url("${skin}")` }}>
          <div className="hull-rooms">
            {teams.map((t) => {
              const roles = ROLE_IDS.filter((r) => roleOwner[r] === t.id)
              return (
                <div key={t.id} className={`room ${t.id === me ? 'me' : ''}`}>
                  <div className="room-name">
                    <span className={`dot ${t.online ? 'on' : ''}`} title={t.online ? 'Verbunden' : 'Nicht verbunden'} />
                    {t.name}
                  </div>
                  <div className="room-roles">
                    {roles.length ? roles.map((r) => <span key={r} title={ROLES[r].skkm}>{roleLabel(r)}</span>) : <span className="muted">Rolle offen</span>}
                  </div>
                </div>
              )
            })}
            {Array.from({ length: empty }, (_, i) => (
              <div key={i} className="room empty">
                <div className="room-name muted">Raum frei</div>
              </div>
            ))}
          </div>
        </div>
        <img src={tail} alt="" />
        {(ignition || flying) && <div className={`flame ${ignition ? 'big' : ''}`} aria-hidden />}
      </div>
    </div>
  )
}
