import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'
import { E3_DIFFS, E3_MAP, E3_STORM_SECTORS, E5_START_KW, DEVICES, LANDING_CODE, MODULES, PLATE, ROLES, SECTOR_CODES, SECTOR_ORDER } from '../src/game/content/flugZumMars'
import { FRAME_H, FRAME_W } from '../src/game/geometry'
import { AUTO_ORDER } from '../src/game/reducer'
import type { RoleId } from '../src/game/types'
import { drawPiece, solveShield } from '../tests/solveShield'

const NET = '/?net=local'

async function advance(host: Page) {
  await host.getByRole('button', { name: /^Weiter:/ }).click()
  await host.getByRole('button', { name: /^Ja, weiter/ }).click()
}

async function setup(context: BrowserContext, n: number, films = false) {
  const host = await context.newPage()
  await host.goto(`${NET}#/`)
  await host.getByLabel('Wie viele Teams').fill(String(n))
  await host.getByRole('button', { name: 'Weiter zu den Übungen' }).click()
  await expect(host.getByText('4 h 05 min')).toBeVisible()
  await host.getByRole('button', { name: 'Spiel starten' }).click()
  const code = (await host.getByTestId('game-code').textContent())!
  expect(code).toMatch(/^ARES-/)
  const teams: Page[] = []
  for (let i = 0; i < n; i++) {
    const p = await context.newPage()
    await p.goto(`${NET}#/play/${code}`)
    await p.getByLabel('Name eurer Organisation').fill(`Organisation ${i + 1}`)
    await p.getByRole('button', { name: 'Beitreten' }).click()
    await expect(p.getByText('Willkommen an Bord')).toBeVisible()
    teams.push(p)
  }
  await host.getByRole('button', { name: 'Automatisch verteilen' }).click()
  if (!films) await host.getByLabel('Filme zwischen den Ereignissen').uncheck()
  await host.getByRole('button', { name: 'Übung starten' }).click()
  await expect(teams[0].getByTestId('phase-title')).toHaveText('Check-in')
  const as = async (role: RoleId) => {
    const p = teams[AUTO_ORDER.indexOf(role) % n]
    const tab = p.getByRole('tab', { name: ROLES[role].section })
    if (await tab.count()) await tab.click()
    return p
  }
  const next = async (title: RegExp) => {
    await advance(host)
    for (const p of teams) await expect(p.getByTestId('phase-title')).toHaveText(title)
  }
  return { host, teams, code, as, next }
}

/** Sicherer Weg als Schübe: [Knopf von Antrieb, Felder]. */
function safePath() {
  const y0 = E3_MAP.findIndex((r) => r.includes('S'))
  const start: [number, number] = [E3_MAP[y0].indexOf('S'), y0]
  const seen = new Map<string, string[]>([[start.join(), []]])
  const queue = [start]
  const dirs: [number, number, string][] = [[1, 0, 'Nach rechts'], [-1, 0, 'Nach links'], [0, 1, 'Nach unten'], [0, -1, 'Nach oben']]
  while (queue.length) {
    const [x, y] = queue.shift()!
    const cur = seen.get(`${x},${y}`)!
    if (E3_MAP[y][x] === 'G') {
      const bursts: [string, number][] = []
      for (const label of cur) {
        const last = bursts[bursts.length - 1]
        if (last && last[0] === label) last[1]++
        else bursts.push([label, 1])
      }
      return bursts
    }
    for (const [dx, dy, label] of dirs) {
      const c = E3_MAP[y + dy]?.[x + dx]
      if (!c || c === '#' || E3_STORM_SECTORS.includes(c) || seen.has(`${x + dx},${y + dy}`)) continue
      seen.set(`${x + dx},${y + dy}`, [...cur, label])
      queue.push([x + dx, y + dy])
    }
  }
  throw new Error('kein Weg')
}

async function clickSvg(page: Page, testId: string, fx: number, fy: number) {
  const box = (await page.getByTestId(testId).boundingBox())!
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
}

const benchName = (m: (typeof MODULES)[number]) => `Werkbank ${m.id.split('-')[1]}`
const partName = (m: (typeof MODULES)[number]) => `Teil ${ROLES[m.owner].section} ${m.id.split('-')[1]} auswählen`

/** Zeichnet mit der Maus Ecke für Ecke auf die Platte und liefert das Teil. */
async function cutPiece(p: Page, m: (typeof MODULES)[number], points: number[][]) {
  await p.getByRole('tab', { name: benchName(m) }).click()
  await p.getByTestId('cutting-plate').scrollIntoViewIfNeeded()
  for (const [x, y] of points) await clickSvg(p, 'cutting-plate', x / PLATE.w, y / PLATE.h)
  await p.getByRole('button', { name: 'Ausschneiden und liefern' }).click()
  await expect(p.getByText('Geliefert', { exact: true })).toBeVisible()
}

for (const n of [2, 6, 7]) {
  test(`komplette Mission mit ${n} Teams`, async ({ context }) => {
    const errors: string[] = []
    context.on('weberror', (e) => errors.push(e.error().message))
    const { host, teams, as, next } = await setup(context, n)

    // Räume im Raumschiff
    await expect(teams[0].locator('.room')).toHaveCount(n)
    await expect(host.locator('.room').first()).toContainText('Organisation 1')
    await expect(host.locator('.room').first()).toContainText('Brücke – LdS')

    // Ereignis 1
    await next(/Ereignis 1/)
    let p = await as('S1')
    for (let i = 1; i <= 5; i++) {
      await p.getByLabel(`Frage ${i}.`).fill(`Antwort ${i}`)
      await p.locator('form.question').nth(i - 1).getByRole('button', { name: 'Senden' }).click()
    }
    p = await as('LS')
    await expect(p.getByText('3,6 und 4,0 mm')).toBeVisible()
    await expect(p.getByText('Antwort 5', { exact: true })).toBeVisible()
    for (let i = 0; i < 5; i++) await p.getByRole('button', { name: 'Korrekt' }).nth(i).click()
    await p.getByRole('button', { name: 'GO für den Start' }).click()

    // Ereignis 2
    await next(/Ereignis 2/)
    p = await as('LS')
    const key = Number(await p.locator('.key').textContent())
    await p.getByRole('button', { name: 'Bauplan senden, Spiel beginnen' }).click()
    p = await as('S6')
    await expect(p.locator('.plan')).not.toContainText('DREIECK')
    await p.getByLabel(/Entschlüsselungscode/).fill(String(key === 25 ? 24 : key + 1))
    await expect(p.locator('.plan')).toContainText('GROSSES DREIECK') // Der falsche Code sieht genauso echt aus.
    await p.getByLabel(/Entschlüsselungscode/).fill(String(key))
    await expect(p.locator('.plan')).toContainText('MODUL 07 GROSSES DREIECK BASIS 12,0 CM SCHENKEL 8,5 CM')
    if (n === 7) {
      // Zerstörte Leitung: Die Werkstätten stehen Maschinenraum im Funk nicht zur Wahl, das Kommunikationsdeck schon.
      const to = p.getByLabel('Empfänger')
      await expect(to.locator('option')).toHaveText(['Organisation 1 – Brücke', 'Organisation 3 – Außeneinsatz', 'Organisation 7 – Kommunikationsdeck', 'Spielleitung'])
      await expect(to.locator('option:checked')).toHaveText('Organisation 7 – Kommunikationsdeck')
      const send = async (from: Page, text: string) => {
        await from.getByLabel('Nachricht').fill(text)
        await from.getByRole('button', { name: 'Senden' }).click()
      }
      // Der ganze Plan geht nicht hinaus. Der Text bleibt stehen, damit niemand neu tippen muss.
      const plan = (await p.locator('.plan li').allTextContents()).join(' ')
      await send(p, plan)
      await expect(p.getByTestId('chat-problem')).toContainText('pro Funkspruch nur ein Modul')
      await expect(p.getByLabel('Nachricht')).toHaveValue(plan)
      await expect(p.locator('.msg')).toHaveCount(0)
      // Ein Modul geht durch, das nächste erst nach der Antwort.
      await send(p, 'Modul 07: großes Dreieck 12 und 8,5')
      const deck = await as('S5')
      await expect(deck.locator('.msg')).toContainText('Modul 07: großes Dreieck 12 und 8,5')
      await expect(p.getByLabel('Nachricht')).toHaveValue('')
      await expect(p.getByTestId('chat-problem')).toHaveCount(0)
      await expect(deck.getByText('Organisation 2 wartet auf eure Antwort')).toBeVisible()
      await send(p, 'Modul 03: Quadrat 4,25')
      await expect(p.getByTestId('chat-problem')).toContainText('Wartet auf die Antwort von Organisation 7')
      await expect(deck.locator('.msg')).toHaveCount(1)
      await deck.getByLabel('Empfänger').selectOption({ label: 'Organisation 2 – Maschinenraum' })
      await send(deck, 'Verstanden: 07 groß, 12 und 8,5')
      await expect(p.locator('.msg')).toHaveCount(2)
      await expect(deck.getByText('wartet auf eure Antwort')).toHaveCount(0)
      await p.getByRole('button', { name: 'Senden' }).click()
      await expect(deck.locator('.msg').last()).toContainText('Modul 03: Quadrat 4,25')
    }
    p = await as('S5')
    await expect(p.getByRole('row', { name: /Modul 07/ })).toContainText('Versorgung1Offen')
    for (const role of ['S2', 'S3', 'S4'] as RoleId[]) {
      p = await as(role)
      for (const m of MODULES.filter((x) => x.owner === role)) await cutPiece(p, m, drawPiece(m.kind))
    }
    p = await as('S5')
    await expect(p.getByRole('row', { name: /Modul 07/ })).toContainText('Geliefert')
    p = await as('S1')
    const solution = solveShield()!
    let rot = 0
    let flip = false
    // Voll, aber falsch: Das letzte Teil liegt zuerst daneben. Das Spiel sagt, dass etwas nicht stimmt.
    const last = MODULES[MODULES.length - 1]
    for (const m of MODULES) {
      const target = solution[m.id]
      if (n === 2 && m === last) {
        await p.getByRole('button', { name: partName(m) }).click()
        const wrong = { x: (target.x + FRAME_W / 2) % FRAME_W, y: target.y }
        await clickSvg(p, 'shield-frame', (wrong.x + 0.5) / FRAME_W, (wrong.y + 0.5) / FRAME_H)
        await expect(p.getByText('das Schild ist noch nicht dicht')).toBeVisible()
        await p.locator('[data-testid=shield-frame] polygon').last().click()
        await expect(p.getByText('das Schild ist noch nicht dicht')).toHaveCount(0)
      }
      await p.getByRole('button', { name: partName(m) }).click()
      while (rot !== target.rot) { await p.getByRole('button', { name: /Drehen/ }).click(); rot = (rot + 1) % 4 }
      if (flip !== target.flip) { await p.getByRole('button', { name: /Spiegeln/ }).click(); flip = target.flip }
      await clickSvg(p, 'shield-frame', (target.x + 0.5) / FRAME_W, (target.y + 0.5) / FRAME_H)
      await expect(p.getByRole('button', { name: partName(m) })).toHaveCount(0)
    }
    await expect(p.getByText('Hitzeschild repariert').first()).toBeVisible()

    // Ereignis 3
    await next(/Ereignis 3/)
    p = await as('S1')
    await p.getByLabel('Nachricht').fill('Kurs nach links')
    await p.getByRole('button', { name: 'Senden' }).click()
    await expect(p.getByRole('alert').filter({ hasText: 'nur Emojis' })).toBeVisible()
    await p.getByLabel('Nachricht').fill('🚀👍')
    await p.getByRole('button', { name: 'Senden' }).click()
    await expect(p.locator('.msg').last()).toContainText('🚀👍')

    // Spielstand übersteht das Neuladen von Spielleiter und Team
    host.on('dialog', (d) => void d.accept())
    await host.reload()
    await expect(host.getByTestId('phase-title')).toHaveText(/Ereignis 3/)
    await host.getByRole('button', { name: 'Fortsetzen' }).click()
    await teams[0].reload()
    await expect(teams[0].getByTestId('phase-title')).toHaveText(/Ereignis 3/)
    await expect(host.locator('.room .dot.on')).toHaveCount(n, { timeout: 15_000 })

    // Labor meldet zuerst falsch, die Spielleitung sieht das, dann korrigiert das Labor.
    p = await as('S2')
    await p.getByLabel('Sektor B im Sturm').check()
    await p.getByLabel('Sektor E im Sturm').check()
    await p.getByRole('button', { name: 'Analyse melden' }).click()
    await expect(p.getByText('Gemeldet: B, E')).toBeVisible()
    await expect(host.getByText(/Labor-Meldung: B, E – falsch/)).toBeVisible()
    await p.getByLabel('Sektor E im Sturm').uncheck()
    await p.getByLabel('Sektor D im Sturm').check()
    await p.getByRole('button', { name: 'Meldung korrigieren' }).click()
    await expect(host.getByText(/Labor-Meldung: B, D – richtig/)).toBeVisible()

    // Versorgung lädt den Schub, Antrieb fliegt ihn mit einem Klick.
    for (const [button, fields] of safePath()) {
      p = await as('S4')
      let left = fields
      for (const amount of [5, 3, 1]) {
        while (left >= amount) {
          await p.getByRole('button', { name: `+${amount} Energie` }).click()
          left -= amount
          await expect(p.getByTestId('charge')).toHaveText(String(fields - left))
        }
      }
      p = await as('S3')
      await expect(p.getByTestId('energy')).toHaveText(String(fields))
      await p.getByRole('button', { name: button }).click()
      await expect(p.getByTestId('energy')).toHaveText('0')
    }
    await expect(p.getByText('durchquert')).toBeVisible()
    for (const [role, puzzle] of [['S1', 'mast'], ['S6', 'panel']] as const) {
      p = await as(role)
      for (const d of E3_DIFFS[puzzle]) await clickSvg(p, `spot-${puzzle}`, d.x / 300, d.y / 260)
      await expect(p.getByText('Fehlerprüfung abgeschlossen')).toBeVisible()
    }
    // Kommunikationsdeck meldet sich über den Funk an alle.
    p = await as('S5')
    await p.getByLabel('Empfänger').selectOption({ label: 'Alle' })
    await p.getByLabel('Nachricht').fill('🚀☄️👍')
    await p.getByRole('button', { name: 'Senden' }).click()
    await expect(p.getByText('Crew-Meldung ist draußen')).toBeVisible()

    // Ereignis 4
    await next(/Ereignis 4/)
    await expect(teams[n - 1].getByTestId('chat-status')).toHaveText('Hauptkanal ausgefallen')
    p = await as('LS')
    await p.getByRole('button', { name: 'Notkanal aktivieren' }).click()
    for (const t of teams.slice(1)) {
      const b = t.getByRole('button', { name: 'Am Notkanal anmelden' })
      await b.click()
      await expect(t.getByText('Ihr seid am Notkanal angemeldet')).toBeVisible()
    }

    // Ereignis 5: Licht und Dämpfer aus, Vorwärmer bleiben an
    await next(/Ereignis 5/)
    p = await as('LS')
    const keep = ['cooling', 'preheat', 'hydro', 'water']
    for (const d of DEVICES.filter((x) => !keep.includes(x.id))) {
      const box = p.locator('.devices li', { hasText: d.name }).getByRole('checkbox')
      await box.click()
      await expect(box).not.toBeChecked()
    }
    const kw = E5_START_KW - DEVICES.filter((x) => !keep.includes(x.id)).reduce((a, x) => a + x.kw, 0)
    await expect(p.getByTestId('kw')).toHaveText(`${kw} kW`)
    await p.getByRole('button', { name: 'Lastverteilung bestätigen' }).click()
    p = await as('S4')
    await expect(p.getByText('Hier wächst das Essen')).toBeVisible()

    // Ereignis 6
    await next(/Ereignis 6/)
    await host.getByLabel('Dauer des Neustarts').fill('12')
    p = await as('LS')
    await p.getByRole('button', { name: 'Reaktor-Neustart einleiten' }).click()
    // Meldung mit fremdem Absender läuft über den Funk der Spielleitung
    await expect(host.getByRole('button', { name: /^Weiter:/ })).toBeVisible()
    await host.getByLabel('Absender').fill('Unbekannter Sender')
    await host.getByLabel('Nachricht').fill('Organisation 1 glänzt immer durch Abwesenheit.')
    await host.getByRole('button', { name: 'Einspielen' }).click()
    await expect(teams[n - 1].locator('.msg.inject')).toContainText('Abwesenheit')
    await expect(teams[n - 1].locator('.msg.inject')).toContainText('Unbekannter Sender')
    const talker = teams[n - 1]
    await talker.getByLabel('Nachricht').fill('Das ist eine Frechheit!')
    await talker.getByRole('button', { name: 'Senden' }).click()
    await expect(talker.getByText('Unterbrechungen bisher: 1 von 3')).toBeVisible()
    p = await as('S5')
    await p.getByLabel('Richtigstellung').fill('Das ist falsch.')
    await p.getByRole('button', { name: 'Veröffentlichen' }).click()
    await expect(p.locator('.msg.statement').last()).toContainText('Das ist falsch.')
    await expect(p.getByText('Reaktor-Neustart abgeschlossen.', { exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(p.getByText('Unterbrechungen bisher: 1 von 3')).toBeVisible()

    // Ereignis 7
    await next(/Ereignis 7/)
    p = await as('S6')
    await expect(p.locator('.fragments.blurred')).toBeVisible()
    p = await as('S1')
    await expect(p.getByText('Ein Teammitglied ist verletzt')).toBeVisible()
    for (const role of SECTOR_ORDER) {
      p = await as(role)
      await p.getByLabel('Sektoren-Code').fill(SECTOR_CODES[role]!)
      await p.getByRole('button', { name: 'An die Brücke senden' }).click()
      await expect(p.getByText(`Gesendet: ${SECTOR_CODES[role]}`)).toBeVisible()
    }
    p = await as('LS')
    await expect(p.getByTestId('matrix-S1')).toHaveText(SECTOR_CODES.S1!)
    await p.getByLabel('Lande-Code').fill('000000000000')
    await p.getByRole('button', { name: 'Landen' }).click()
    await expect(p.getByText('0 von 6 Blöcken')).toBeVisible()
    await p.getByLabel('Lande-Code').fill(LANDING_CODE)
    await p.getByRole('button', { name: 'Landen' }).click()
    await expect(p.getByText('Touchdown!')).toBeVisible()

    // Lessons Learned
    await next(/Lessons Learned/)
    await expect(teams[0].getByText('Mission erfüllt')).toBeVisible()
    await teams[0].getByLabel('Notiz').fill('Funk klappte gut')
    await teams[0].getByRole('button', { name: 'Hinzufügen' }).click()
    await expect(host.locator('.notes')).toContainText('Funk klappte gut')
    await expect(host.locator('.timeline li').first()).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('Filme laufen bei allen gleichzeitig, ohne Halt, und hängen vom Spielverlauf ab', async ({ context }) => {
  const { host, teams, as } = await setup(context, 2, true)
  const film = teams[1].getByTestId('cutscene')
  const gone = async () => { for (const p of [host, ...teams]) await expect(p.getByTestId('cutscene')).toHaveCount(0, { timeout: 30_000 }) }
  // Beim Start in den Check-in läuft noch kein Film, damit sich erst alle einloggen. Der Titelfilm folgt danach.
  await expect(film).toHaveCount(0)
  await advance(host)
  await expect(film).toContainText('Mission Red Planet')
  await expect(host.getByTestId('cutscene')).toBeVisible()
  await teams[1].getByRole('button', { name: 'Überspringen' }).click()
  // Überspringt ein Team, führt das nur zum Standbild und gilt nur für das eigene Gerät. Freigeben muss niemand.
  await expect(teams[1].getByTestId('cutscene-wait')).toContainText('Gleich geht es weiter')
  await expect(host.getByTestId('cutscene')).toContainText('Mission Red Planet')
  // Überspringt die Spielleitung, startet der nächste Film sofort und bei allen.
  await host.getByRole('button', { name: 'Für alle überspringen' }).click()
  for (const p of [host, ...teams]) await expect(p.getByTestId('cutscene')).toContainText('Startvorbereitung', { timeout: 2000 })
  await expect(host.getByTestId('cutscene-wait')).toHaveCount(0)
  await expect(host.getByRole('button', { name: /Weiter für alle|Fortsetzen/ })).toHaveCount(0)
  // Ohne Überspringen gehen die Filme von selbst ineinander über, danach beginnt das Ereignis.
  await expect(film).toContainText('GO oder NO-GO?', { timeout: 15_000 })
  await gone()
  await expect(teams[1].getByTestId('phase-title')).toHaveText(/Ereignis 1/)
  const bridge = await as('LS')
  await bridge.getByRole('button', { name: /GO für den Start/ }).click()
  await advance(host)
  await expect(film).toContainText('Erfolgreich gestartet')
  await expect(teams[0].getByTestId('cutscene')).toContainText('auf dem Weg zum Mars')

  // Neuladen während des Films: läuft weiter, danach folgt von selbst der Einschlag.
  await teams[1].getByRole('button', { name: 'Musik ausschalten' }).click()
  await expect(host.getByRole('button', { name: 'Musik ausschalten' })).toBeVisible() // Stumm gilt nur für das eigene Gerät
  await teams[1].reload()
  await expect(film).toBeVisible()
  await expect(teams[1].getByRole('button', { name: 'Musik einschalten' })).toBeVisible()
  // Kein Aufblitzen zwischen zwei Filmen: weder Wartehinweis noch eine Lücke, durch die das Spiel zu sehen wäre
  await teams[0].evaluate(() => {
    const seen = { wait: 0, gap: 0 }
    Object.assign(window, { seen })
    new MutationObserver(() => {
      if (document.querySelector('[data-testid=cutscene-wait]')) seen.wait++
      if (!document.querySelector('[data-testid=cutscene]')) seen.gap++
    }).observe(document.body, { childList: true, subtree: true })
  })
  await expect(film).toContainText('METEORITEN VORAUS', { timeout: 30_000 })
  await expect(teams[0].getByTestId('cutscene')).toContainText('METEORITEN VORAUS')
  expect(await teams[0].evaluate(() => (window as unknown as { seen: unknown }).seen)).toEqual({ wait: 0, gap: 0 })
  await expect(host.getByTestId('cutscene')).toContainText('WIR SIND GETROFFEN', { timeout: 30_000 })
  await teams[1].getByRole('button', { name: 'Überspringen' }).click()
  // Das Wartebild zeigt weiter den Film, und das Spiel dahinter ist nicht bedienbar
  await expect(teams[1].locator('.film canvas, .film img.on').first()).toBeVisible()
  await expect(teams[1].locator('[inert]')).toHaveCount(1)
  // Nach dem letzten Film beginnt das Ereignis sofort, ohne Titelkarte. Der Film liefe sonst noch rund 20 Sekunden.
  await host.getByRole('button', { name: 'Für alle überspringen' }).click()
  for (const p of [host, ...teams]) {
    await expect(p.getByTestId('cutscene')).toHaveCount(0, { timeout: 2000 })
    await expect(p.locator('.cut-wrap')).toHaveCount(0, { timeout: 2000 })
  }
  await expect(teams[1].getByTestId('phase-title')).toHaveText(/Ereignis 2/)
  await expect(host.locator('[inert]')).toHaveCount(0)
})

test('Ereignis 1: Teams überschreiben sich die Antworten nicht', async ({ context }) => {
  const { as, next } = await setup(context, 3)
  await next(/Ereignis 1/)
  const send = async (p: Page, text: string) => {
    await p.getByLabel('Frage 1.').fill(text)
    await p.locator('form.question').first().getByRole('button', { name: 'Senden' }).click()
    await expect(p.getByText(`Gesendet: ${text}`)).toBeVisible()
  }
  const first = await as('S6')
  await send(first, 'Antwort Team 2')
  const second = await as('S1')
  await send(second, 'Antwort Team 3')
  await expect(first.getByText('Gesendet: Antwort Team 2')).toBeVisible()
  await expect(first.getByText('Antwort Team 3')).toHaveCount(0)

  const bridge = await as('LS')
  await expect(bridge.getByText('Antwort Team 2', { exact: true })).toBeVisible()
  await expect(bridge.getByText('Antwort Team 3', { exact: true })).toBeVisible()

  // NO-GO gibt der Brücke und den Teams sichtbar Rückmeldung
  await bridge.getByRole('button', { name: /^NO-GO/ }).click()
  await expect(bridge.locator('.notice', { hasText: 'Startfenster verschoben' })).toBeVisible()
  await expect(bridge.getByRole('button', { name: 'GO für den Start' })).toBeVisible()
  const team = await as('S1')
  await expect(team.locator('.notice', { hasText: 'Startfenster verschoben' })).toBeVisible()
})

test('Musik lässt sich beim Beitritt abwählen und im Film wieder einschalten', async ({ context }) => {
  const page = await context.newPage()
  await page.goto(`${NET}#/uebungen?teams=2`)
  await page.getByRole('button', { name: 'Spiel starten' }).click()
  const code = (await page.getByTestId('game-code').textContent())!
  await page.getByLabel('Organisation vorab eintragen').fill('Vorab')
  await page.getByRole('button', { name: 'Eintragen' }).click()
  const team = await context.newPage()
  await team.goto(`${NET}#/play/${code}`)
  await team.getByLabel('Name eurer Organisation').fill('Org B')
  await expect(page.getByRole('button', { name: 'Musik testen' })).toBeVisible()
  await page.getByRole('button', { name: 'Musik testen' }).click()
  await expect(page.getByRole('button', { name: 'Test stoppen' })).toBeVisible()
  await page.getByRole('button', { name: 'Test stoppen' }).click()
  await expect(team.getByLabel('Musik und Klänge')).toBeChecked()
  await expect(team.getByRole('button', { name: 'Musik testen' })).toBeEnabled()
  await team.getByLabel('Musik und Klänge').uncheck()
  await expect(team.getByRole('button', { name: 'Musik testen' })).toBeDisabled()
  await team.getByRole('button', { name: 'Beitreten' }).click()
  await expect(team.getByText('Willkommen an Bord')).toBeVisible()
  await page.getByRole('button', { name: 'Automatisch verteilen' }).click()
  await page.getByRole('button', { name: 'Übung starten' }).click()
  await advance(page)
  await expect(team.getByRole('button', { name: 'Musik einschalten' })).toBeVisible()
  await team.getByRole('button', { name: 'Musik einschalten' }).click()
  await expect(team.getByRole('button', { name: 'Musik ausschalten' })).toBeVisible()
})

test('Übungsübersicht erklärt, was beübt wird', async ({ page }) => {
  await page.goto(`${NET}#/uebungen?teams=3`)
  const item = page.getByText('Desinformationskampagnen ausstehen')
  await expect(item).toBeHidden()
  await page.getByText('Was wird beübt?').click()
  await expect(item).toBeVisible()
  await expect(page.locator('.trains li')).toHaveCount(5)
})

test('Weiter muss bestätigt werden', async ({ context }) => {
  const { host, teams, next } = await setup(context, 2)
  await next(/Ereignis 1/)
  await next(/Ereignis 2/)
  const title = teams[0].getByTestId('phase-title')
  const weiter = host.getByRole('button', { name: /^Weiter:/ })
  const dialog = host.locator('dialog.confirm')

  // Der Klick allein schaltet nicht weiter, offene Punkte werden genannt
  await weiter.click()
  await expect(dialog).toContainText('Wirklich weiter zu „Ionensturm“?')
  await expect(dialog).toContainText('−15 Hülle und −25 Sauerstoff')
  await host.waitForTimeout(500)
  await expect(title).toHaveText(/Ereignis 2/)

  // Fokus liegt auf Abbrechen: ein versehentliches Enter löst nichts aus
  await expect(host.getByRole('button', { name: 'Abbrechen' })).toBeFocused()
  await host.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(title).toHaveText(/Ereignis 2/)

  // Escape bricht ebenfalls ab
  await weiter.click()
  await host.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(title).toHaveText(/Ereignis 2/)

  // Doppelklick auf Weiter schaltet nicht weiter
  await weiter.dblclick({ force: true }).catch(() => {})
  await host.waitForTimeout(300)
  await expect(title).toHaveText(/Ereignis 2/)
  await host.getByRole('button', { name: 'Abbrechen' }).click()

  // Erst die Bestätigung schaltet weiter
  await advance(host)
  await expect(title).toHaveText(/Ereignis 3/)
})

test('Spielleiter schließt den Browser mitten im Reaktor-Neustart', async ({ context }) => {
  const { host: first, teams, as, next } = await setup(context, 2)
  for (const title of [/Ereignis 1/, /Ereignis 2/, /Ereignis 3/, /Ereignis 4/]) await next(title)
  const bridge = await as('LS')
  await bridge.getByRole('button', { name: 'Notkanal aktivieren' }).click()
  await next(/Ereignis 5/)
  await as('LS')
  const keep = ['Hauptreaktor-Kühlung', 'Triebwerks-Vorwärmer', 'Hydrokulturen', 'Warmwasser']
  for (const li of await bridge.locator('.devices li').all()) {
    const text = (await li.textContent())!
    const box = li.getByRole('checkbox')
    if (!keep.some((k) => text.includes(k)) && (await box.isChecked())) { await box.click(); await expect(box).not.toBeChecked() }
  }
  await advance(first)
  await expect(teams[0].getByTestId('phase-title')).toHaveText(/Ereignis 6/)
  await first.getByLabel('Dauer des Neustarts').fill('8')
  await (await as('LS')).getByRole('button', { name: 'Reaktor-Neustart einleiten' }).click()
  await expect(first.getByText('Neustart: läuft')).toBeVisible()
  const hull = await first.getByTestId('gauge-hull').textContent()

  await first.close()
  await expect(teams[0].getByText('Spielleitung getrennt')).toBeVisible({ timeout: 20_000 })
  await expect(teams[0].locator('.timer')).toContainText('Pause')

  // Länger weg, als der Neustart dauert
  await teams[0].waitForTimeout(10_000)

  const host = await context.newPage()
  await host.goto(`${NET}#/`)
  await host.getByRole('link', { name: 'Fortsetzen' }).first().click()
  await expect(host.getByTestId('phase-title')).toHaveText(/Ereignis 6/)
  await expect(host.getByTestId('gauge-hull')).toHaveText(hull!)
  await expect(host.locator('.room .dot.on')).toHaveCount(2, { timeout: 15_000 })
  await expect(host.getByText('Neustart: läuft')).toBeVisible()
  await expect(teams[0].getByText('Spielleitung getrennt')).toHaveCount(0)
  await expect(teams[0].getByText('Die Übung ist pausiert').first()).toBeVisible()

  // Während der Pause ist nichts passiert, danach läuft die Restzeit
  await host.waitForTimeout(2000)
  await expect(host.getByText('Neustart: läuft')).toBeVisible()
  await host.getByRole('button', { name: 'Fortsetzen' }).click()
  await expect(teams[0].locator('.notice', { hasText: 'Die Übung ist pausiert' })).toHaveCount(0)
  await expect(host.getByText('Neustart: fertig')).toBeVisible({ timeout: 15_000 })

  // Zweiter Tab darf nicht zum zweiten Spielleiter werden
  const second = await context.newPage()
  await second.goto(host.url())
  await expect(second.getByText('Spiel ist schon geöffnet')).toBeVisible({ timeout: 10_000 })

  // Schließen fragt nach
  const dialog = host.waitForEvent('dialog')
  await host.close({ runBeforeUnload: true })
  const asked = await dialog
  expect(asked.type()).toBe('beforeunload')
  await asked.dismiss()
  await expect(host.getByTestId('phase-title')).toHaveText(/Ereignis 6/)
})

test('Kein Ereignis endet in einer Sackgasse', async ({ context }) => {
  const { host, as, next } = await setup(context, 2)
  await next(/Ereignis 1/)
  await next(/Ereignis 2/)
  // Ein falsch geschnittenes Teil fällt bei Außeneinsatz auf, kommt zurück und lässt sich neu schneiden
  let p = await as('S2')
  const part = MODULES.find((m) => m.owner === 'S2')!
  await expect(p.getByRole('button', { name: 'Ausschneiden und liefern' })).toBeDisabled()
  await cutPiece(p, part, [[1, 1], [6, 1], [1, 7]])
  const s1 = await as('S1')
  await expect(s1.getByText('Maße falsch')).toBeVisible()
  await s1.getByRole('button', { name: 'Zurückweisen' }).click()
  await expect(p.getByText('zurückgewiesen')).toBeVisible()
  // Eine Ecke mit der Maus ziehen: Die Maße laufen mit
  const box = (await p.getByTestId('cutting-plate').boundingBox())!
  const spot = (x: number, y: number) => [box.x + (box.width * x) / PLATE.w, box.y + (box.height * y) / PLATE.h] as const
  for (const [from, to, size] of [[7, 9, '8,00 cm'], [9, 7, '6,00 cm']] as const) {
    await p.mouse.move(...spot(1, from))
    await p.mouse.down()
    await p.mouse.move(...spot(1, to), { steps: 5 })
    await p.mouse.up()
    await expect(p.getByTestId('measure')).toContainText(size)
  }
  // Mit der Tastatur korrigieren: Ecke B einen Zentimeter nach rechts
  await p.getByRole('button', { name: /^Ecke B/ }).focus()
  await p.keyboard.press('Shift+ArrowRight')
  await expect(p.getByTestId('measure')).toContainText('8,49 cm')
  await p.getByRole('button', { name: 'Ausschneiden und liefern' }).click()
  await expect(s1.getByRole('button', { name: partName(part) })).toBeEnabled()
  await expect(s1.getByText('Maße falsch')).toHaveCount(0)

  // Zu viel Schub geladen: Er lässt sich ablassen, die Energie kommt zurück
  await next(/Ereignis 3/)
  p = await as('S4')
  await expect(p.getByRole('button', { name: 'Schub ablassen' })).toBeDisabled()
  for (let i = 1; i <= 3; i++) { await p.getByRole('button', { name: '+5 Energie' }).click(); await expect(p.getByTestId('charge')).toHaveText(String(i * 5)) }
  await p.getByRole('button', { name: 'Schub ablassen' }).click()
  await expect(p.getByTestId('charge')).toHaveText('0')

  // Reaktor-Neustart: Der Countdown steht in der Pause still
  for (const title of [/Ereignis 4/, /Ereignis 5/, /Ereignis 6/]) await next(title)
  p = await as('LS')
  await p.getByRole('button', { name: 'Reaktor-Neustart einleiten' }).click()
  const left = p.getByTestId('restart-left')
  await host.getByRole('button', { name: 'Pausieren' }).click()
  await expect(p.locator('.timer')).toContainText('Pause')
  await p.waitForTimeout(1200)
  const frozen = await left.textContent()
  await p.waitForTimeout(2500)
  await expect(left).toHaveText(frozen!)
  await host.getByRole('button', { name: 'Fortsetzen' }).click()
  await expect(left).not.toHaveText(frozen!)

  // Nach aufgehobenem Scheitern zählt die Spielleitung neu
  const talk = async (text: string) => {
    await p.getByLabel('Nachricht').fill(text)
    await p.getByRole('button', { name: 'Senden' }).click()
  }
  for (let i = 1; i <= 3; i++) { await talk(`Störung ${i}`); await expect(p.getByText(`Unterbrechungen bisher: ${i} von 3`)).toBeVisible() }
  await expect(p.getByText('Mission gescheitert')).toBeVisible()
  await host.getByRole('button', { name: 'Scheitern aufheben und weiterspielen' }).click()
  await expect(p.getByText('Mission gescheitert')).toHaveCount(0)
  await talk('Störung 4')
  await expect(p.getByText('Unterbrechungen bisher: 1 von 3')).toBeVisible()
  await expect(p.getByText('Mission gescheitert')).toHaveCount(0)

  // Auch die Landung bleibt nach aufgehobenem Scheitern möglich
  await next(/Ereignis 7/)
  p = await as('LS')
  for (let i = 0; i < 3 && !(await p.getByText('Mission gescheitert').count()); i++) {
    await p.getByLabel('Lande-Code').fill('000000000000')
    await p.getByRole('button', { name: 'Landen' }).click()
    await p.waitForTimeout(400)
  }
  await expect(p.getByText('Mission gescheitert')).toBeVisible()
  await host.getByRole('button', { name: 'Scheitern aufheben und weiterspielen' }).click()
  await expect(p.getByText('Mission gescheitert')).toHaveCount(0)
  await p.getByLabel('Lande-Code').fill(LANDING_CODE)
  await p.getByRole('button', { name: 'Landen' }).click()
  await expect(p.getByText('Touchdown!')).toBeVisible()
})

test('Ohne Sauerstoff entscheidet die Spielleitung: nachgeben oder beenden', async ({ context }) => {
  const { host, teams, as, next } = await setup(context, 2)
  await next(/Ereignis 1/)
  await next(/Ereignis 2/)
  // Die Uhr steht, bis die Brücke den Bauplan sendet.
  await host.waitForTimeout(1500)
  for (const p of [host, ...teams]) await expect(p.locator('.timer')).toContainText('00:00')
  await (await as('LS')).getByRole('button', { name: 'Bauplan senden, Spiel beginnen' }).click()
  for (const p of [host, ...teams]) await expect(p.locator('.timer')).not.toContainText('00:00')
  const gauge = host.getByTestId('gauge-oxygen')
  await host.getByText('Schiffswerte korrigieren').click()
  const minus = host.locator('.adjust .row', { hasText: 'Sauerstoff' }).getByRole('button', { name: '−5' })
  const drain = async () => { while ((await gauge.textContent()) !== '0%') await minus.click() }
  await drain()
  await expect(teams[1].getByText('Der Sauerstoff ist aufgebraucht.')).toBeVisible()
  await host.getByRole('button', { name: '+25 % (7,5 min)' }).click()
  await expect(gauge).toHaveText(/2[45]%/)
  await expect(teams[1].getByText('Der Sauerstoff ist aufgebraucht.')).toHaveCount(0)
  await expect(host.getByRole('button', { name: 'Spiel beenden' })).toHaveCount(0)

  await drain()
  await host.getByRole('button', { name: 'Spiel beenden' }).click()
  await host.getByRole('button', { name: 'Abbrechen' }).click()
  await expect(host.getByTestId('phase-title')).toHaveText(/Ereignis 2/)
  await host.getByRole('button', { name: 'Spiel beenden' }).click()
  await host.getByRole('button', { name: 'Ja, Spiel beenden' }).click()
  for (const p of [host, ...teams]) {
    await expect(p.getByTestId('phase-title')).toHaveText('Lessons Learned')
    await expect(p.getByText('Der Sauerstoff der ARES 1 ist aufgebraucht.').first()).toBeVisible()
  }
})

test('Entferntes Team erfährt davon und kann neu beitreten', async ({ context }) => {
  const host = await context.newPage()
  await host.goto(`${NET}#/uebungen?teams=2`)
  await host.getByRole('button', { name: 'Spiel starten' }).click()
  const code = (await host.getByTestId('game-code').textContent())!
  const team = await context.newPage()
  await team.goto(`${NET}#/play/${code}`)
  await team.getByLabel('Name eurer Organisation').fill('Org B')
  await team.getByRole('button', { name: 'Beitreten' }).click()
  await expect(team.getByText('Willkommen an Bord')).toBeVisible()
  await host.getByRole('button', { name: 'Entfernen' }).click()
  await expect(team.getByText('Ihr seid nicht mehr dabei')).toBeVisible()
  await team.getByRole('button', { name: 'Neu beitreten' }).click()
  await team.getByLabel('Name eurer Organisation').fill('Org C')
  await team.getByRole('button', { name: 'Beitreten' }).click()
  await expect(team.getByText('Willkommen an Bord')).toBeVisible()
  await expect(team.getByText('Org C').first()).toBeVisible()
})

test('Hilfe, Mindestanzahl und Spielleiter als Brücke', async ({ context }) => {
  const page = await context.newPage()
  await page.goto(`${NET}#/`)
  await page.getByLabel('Wie viele Teams').fill('1')
  await page.getByRole('button', { name: 'Weiter zu den Übungen' }).click()
  await expect(page.getByText('mindestens 2 Teams')).toBeVisible()

  await page.getByRole('button', { name: 'Hilfe zu SKKM' }).click()
  await expect(page.getByText('Staatliches Krisen- und Katastrophenschutzmanagement')).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Öffentlichkeitsarbeit').first()).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click()

  // Lizenznennung ist auch ohne Filme erreichbar
  await page.getByRole('button', { name: 'Mitwirkende und Lizenzen' }).click()
  await expect(page.getByRole('dialog').getByText('Scott Buckley').first()).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click()

  await page.getByLabel('Wie viele Teams').fill('2')
  await page.getByRole('button', { name: 'Weiter zu den Übungen' }).click()
  await page.getByRole('button', { name: 'Spiel starten' }).click()
  const code = (await page.getByTestId('game-code').textContent())!
  await page.getByLabel('Spielleiter spielt die Brücke').check()
  await page.getByLabel('Name der eigenen Organisation').fill('Leitstelle')
  await page.getByRole('button', { name: 'Speichern' }).click()
  const team = await context.newPage()
  await team.goto(`${NET}#/play/${code}`)
  await team.getByLabel('Name eurer Organisation').fill('Org B')
  await team.getByRole('button', { name: 'Beitreten' }).click()
  await expect(team.getByText('Willkommen an Bord')).toBeVisible()
  await page.getByRole('button', { name: 'Automatisch verteilen' }).click()
  await page.getByLabel('Filme zwischen den Ereignissen').uncheck()
  await page.getByRole('button', { name: 'Übung starten' }).click()
  await page.getByRole('tab', { name: 'Brücke' }).click()
  await expect(page.locator('.room', { hasText: 'Leitstelle' })).toContainText('Brücke – LdS')
  await expect(page.getByRole('tab', { name: 'Spielleitung' })).toBeVisible()
  await expect(team.locator('.room', { hasText: 'Org B' })).toContainText('Versorgung – S4')
})

test('Funk: zwei Tabs desselben Teams, fehlender Empfänger und verlorene Verbindung', async ({ context }) => {
  const { host, teams } = await setup(context, 2)
  const [a, b] = teams
  const send = async (from: Page, text: string) => {
    await from.getByLabel('Nachricht').fill(text)
    await from.getByRole('button', { name: 'Senden' }).click()
  }
  // Ein duplizierter Tab übernimmt die Anmeldung des Teams. Früher war der erste Tab danach stumm.
  const opened = context.waitForEvent('page')
  await b.evaluate(() => void window.open(location.href))
  const copy = await opened
  await expect(copy.locator('.room.me')).toContainText('Organisation 2')
  await send(b, 'aus dem ersten Tab')
  await send(copy, 'aus dem zweiten Tab')
  for (const p of [a, b, copy]) await expect(p.locator('.msg')).toHaveCount(2)
  await expect(b.getByLabel('Nachricht')).toHaveValue('')

  // Ist der Empfänger nicht da, zeigt die Liste das. Er liest die Nachricht, sobald er zurück ist.
  await copy.close()
  await b.close()
  const to = a.getByLabel('Empfänger').locator('option').nth(1)
  await expect(to).toHaveText(/^Organisation 2 – .*Maschinenraum.* \(nicht verbunden\)$/)
  await a.getByLabel('Empfänger').selectOption({ index: 1 })
  await send(a, 'für später')
  await expect(a.locator('.msg').last()).toContainText('für später')
  const back = await context.newPage()
  await back.goto(a.url())
  await back.getByLabel('Name eurer Organisation').fill('Organisation 2')
  await back.getByRole('button', { name: 'Beitreten' }).click()
  await expect(back.locator('.msg').last()).toContainText('für später')
  await expect(to).not.toContainText('nicht verbunden')

  // Ohne Spielleitung bleibt der Text im Feld, und der Grund steht daneben.
  host.on('dialog', (d) => void d.accept())
  await host.close()
  await expect(a.getByText('Spielleitung getrennt')).toBeVisible()
  await send(a, 'hört mich jemand?')
  await expect(a.getByTestId('chat-problem')).toContainText('Keine Verbindung')
  await expect(a.getByLabel('Nachricht')).toHaveValue('hört mich jemand?')
})

test('Externe Kommunikation blendet den Chat aus', async ({ context }) => {
  const page = await context.newPage()
  await page.goto(`${NET}#/uebungen?teams=2`)
  await page.getByRole('button', { name: 'Spiel starten' }).click()
  const code = (await page.getByTestId('game-code').textContent())!
  await page.getByLabel(/Externe Tools/).check()
  await page.getByLabel('Organisation vorab eintragen').fill('Vorab')
  await page.getByRole('button', { name: 'Eintragen' }).click()
  const team = await context.newPage()
  await team.goto(`${NET}#/play/${code}`)
  await team.getByLabel('Name eurer Organisation').fill('Org B')
  await team.getByRole('button', { name: 'Beitreten' }).click()
  await expect(team.getByText('Willkommen an Bord')).toBeVisible()
  await page.getByRole('button', { name: 'Automatisch verteilen' }).click()
  await page.getByLabel('Filme zwischen den Ereignissen').uncheck()
  await page.getByRole('button', { name: 'Übung starten' }).click()
  await expect(team.getByText('externe Tools')).toBeVisible()
  await expect(team.getByLabel('Nachricht')).toHaveCount(0)
})

test('Filmseite zeigt alle Filme ohne laufendes Spiel', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./filmares.html')
  const cards = page.locator('.film-card')
  await expect(cards).toHaveCount(9)
  await expect(cards.first()).toContainText('Titelfilm, Startvorbereitung, Flugkontrolle')

  // Überspringen geht direkt zum nächsten Film und nach dem letzten zurück zur Übersicht
  await cards.nth(1).click()
  const film = page.getByTestId('cutscene')
  await expect(film).toContainText('Erfolgreich gestartet', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Überspringen' }).click()
  await expect(film).toContainText('WIR SIND GETROFFEN')
  await expect(page.getByTestId('cutscene-wait')).toHaveCount(0)
  await page.getByRole('button', { name: 'Überspringen' }).click()
  await expect(film).toHaveCount(0)

  // Scheitern gehört auch dazu, danach lässt sich der nächste Film starten
  await cards.last().click()
  await expect(film).toContainText('Mission in Gefahr', { timeout: 20_000 })
  expect(errors).toEqual([])
})
