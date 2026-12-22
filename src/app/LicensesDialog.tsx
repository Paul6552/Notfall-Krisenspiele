import { useRef } from 'react'
import { CREDITS, LICENSE_URLS } from '../game/content/credits'

export function LicensesButton() {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button className="link" onClick={() => ref.current?.showModal()}>Mitwirkende und Lizenzen</button>
      <dialog ref={ref} className="help" aria-labelledby="licenses-title" onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="help-body">
          <header className="row between">
            <h2 id="licenses-title">Mitwirkende und Lizenzen</h2>
            <button className="icon-btn" aria-label="Schließen" onClick={() => ref.current?.close()}>✕</button>
          </header>
          <p>Entwickelt von Christoph Paul Pedretscher. Das Spiel verwendet außerdem diese frei lizenzierten Werke:</p>
          <div className="table-scroll">
            <table className="roles">
              <thead><tr><th>Werk</th><th>Von</th><th>Lizenz</th></tr></thead>
              <tbody>
                {CREDITS.map((c) => (
                  <tr key={c.title}>
                    <td>{c.kind}: <a href={c.url} target="_blank" rel="noreferrer">{c.title}</a>{c.note && <span className="muted small"> ({c.note})</span>}</td>
                    <td>{c.by}</td>
                    <td><a href={LICENSE_URLS[c.license]} target="_blank" rel="noreferrer">{c.license}</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </dialog>
    </>
  )
}
