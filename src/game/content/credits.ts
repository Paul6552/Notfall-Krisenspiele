/** Fremde Werke im Spiel. Erscheint im Abspann und unter „Mitwirkende und Lizenzen“. Die README nennt zusätzlich die Dateien. */
export interface Credit { kind: string; title: string; by: string; license: string; url: string; note?: string }

const CC_BY = 'CC BY 4.0'
const CC0 = 'CC0'
const buckley = (title: string, slug: string): Credit => ({ kind: 'Musik', title, by: 'Scott Buckley', license: CC_BY, url: `https://www.scottbuckley.com.au/library/${slug}/`, note: 'Ausschnitt, Lautstärke angepasst' })

export const CREDITS: Credit[] = [
  buckley('Starfire', 'starfire'),
  buckley('Vanguard', 'vanguard'),
  buckley('Terminus', 'terminus'),
  buckley('The Climb', 'the-climb'),
  buckley('Red', 'red'),
  buckley('Simulacra', 'simulacra'),
  buckley('Discovery', 'discovery'),
  buckley('Juggernaut', 'juggernaut'),
  buckley('Nightfall', 'nightfall'),
  buckley('Emergent', 'emergent'),
  buckley('Victor Lux', 'victor-lux'),
  buckley('Penumbra', 'penumbra'),
  buckley('The Spaces Between', 'the-spaces-between'),
  { kind: 'Planeten und Sterne', title: 'Solar Textures', by: 'Solar System Scope', license: CC_BY, url: 'https://www.solarsystemscope.com/textures/', note: 'verkleinert und umgewandelt' },
  { kind: 'Geräusche', title: 'Rocket Launch', by: 'qubodup', license: CC0, url: 'https://opengameart.org/content/rocket-launch' },
  { kind: 'Geräusche', title: '25 CC0 bang / firework SFX', by: 'rubberduck', license: CC0, url: 'https://opengameart.org/content/25-cc0-bang-firework-sfx' },
  { kind: 'Geräusche', title: '50 CC0 Sci-Fi SFX', by: 'rubberduck', license: CC0, url: 'https://opengameart.org/content/50-cc0-sci-fi-sfx' },
  { kind: 'Geräusche', title: '100 CC0 SFX', by: 'rubberduck', license: CC0, url: 'https://opengameart.org/content/100-cc0-sfx' },
  { kind: 'Geräusche', title: 'Muffled Distant Explosion', by: 'NenadSimic', license: CC0, url: 'https://opengameart.org/content/muffled-distant-explosion' },
  { kind: '3D-Darstellung', title: 'three.js', by: 'three.js authors', license: 'MIT', url: 'https://threejs.org' },
]

export const LICENSE_URLS: Record<string, string> = {
  [CC_BY]: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  [CC0]: 'https://creativecommons.org/publicdomain/zero/1.0/deed.de',
  MIT: 'https://opensource.org/license/mit',
}

/** Für den Abspann: je Bereich die Namen, ohne Wiederholung. */
export const creditLines = () => {
  const kinds = new Map<string, Set<string>>()
  for (const c of CREDITS) kinds.set(c.kind, (kinds.get(c.kind) ?? new Set()).add(`${c.by} (${c.license})`))
  return [...kinds].map(([kind, names]) => ({ kind, names: [...names].join(', ') }))
}
