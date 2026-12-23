# Krisenübung „Flug zum Mars“

Browserspiel für Notfall- und Krisenübungen nach SKKM. Organisationen an verschiedenen Standorten spielen gemeinsam über das Internet, jede in einer Stabsrolle. Grundlage ist das interne Konzept „Mission Red Planet“.

React, Vite und TypeScript. Es gibt keinen eigenen Backendserver.

## Starten

```bash
npm install
npm run dev        # Entwicklung
npm run build      # Statische Seite in dist/
```

Das Spiel läuft unter **https://paul6552.github.io/Notfall-Krisenspiele/**. Jeder Push auf `main` prüft die Tests und veröffentlicht die Seite neu (`.github/workflows/pages.yml`). Alle Beteiligten brauchen dieselbe Adresse.

## Ablauf einer Übung

1. **Vorher:** Jede Organisation öffnet „Verbindung vor der Übung testen“. Zwei Organisationen geben dasselbe Testwort ein. So zeigt sich früh, ob ein Firmennetz WebRTC blockiert.
2. **Spielleiter:** Teamzahl eingeben, „Flug zum Mars“ starten, Spielnummer oder Einladungslink verschicken.
3. **Teams:** Mit der Spielnummer und ihrem Organisationsnamen beitreten.
4. **Spielleiter:** Rollen vergeben, festlegen, ob er selbst die Brücke spielt und ob der Chat im Spiel oder externe Tools genutzt werden. Dann die Übung starten.
5. **Während der Übung:** Der Spielleiter schaltet Ereignisse per Knopf weiter. Timer sind nur Richtwerte.

### Filme zwischen den Ereignissen

Nach jedem „Weiter“ läuft bei allen gleichzeitig ein kurzer Film von 9 bis 26 Sekunden: vom Start der ARES 1 bis zur Landung auf dem Mars. Der Ausgang hängt vom Spielverlauf ab. „Gestartet mit Verspätung“ erscheint zum Beispiel nur, wenn die Brücke das Startfenster mit einem NO-GO verschoben hat.

Die Filme sind 3D-Szenen, die der Browser live zeichnet (three.js). Es gibt keine Videodateien. Manche Übergänge haben zwei Filme hintereinander:

- Beim Start in den Check-in läuft noch kein Film, damit sich erst alle einloggen. Verlässt die Spielleitung den Check-in, laufen nacheinander der Titelfilm, die Startvorbereitung und die Flugkontrolle, die die letzte Überprüfung anfordert.
- Nach dem Start folgen Alarm, Meteoritenschauer und die Treffer, die zum Hüllenschaden führen.
- Vor Ereignis 3 trifft der Sonnen-Ionensturm das Schiff. Dann fliegt die Kamera durch die Fenster der ARES 1 („An Bord: Kommunikationsserver“) bis in den Serverraum, wo der Sturm die Server lahmlegt.
- Vor Ereignis 4 trifft ein Meteorit die Satellitenschüssel, vor Ereignis 5 steigt der Reaktor auf 410 kW, vor Ereignis 7 wartet die nervöse Crew auf der Brücke.
- Nach der Landung feiert die Crew. Danach läuft in der Marsdämmerung der Abspann mit allen Organisationen. Erst dann beginnt „Lessons Learned“.

Die Filme halten nicht an. Ist ein Film zu Ende, startet sofort der nächste oder das Ereignis, dessen Uhr erst ab dann läuft. Zwischen zwei Filmen ist das Spiel nicht zu sehen. Anhalten kann die Spielleitung nur im Spiel mit „Pausieren“. Einzige Ausnahme: Kommt die Spielleitung nach einem geschlossenen Browser zurück, ist die Übung pausiert. Ein laufender Film bleibt dann am Ende stehen, bis sie dort „Fortsetzen“ drückt. Überspringt die Spielleitung einen Film, endet er sofort bei allen und der nächste Film oder das Ereignis beginnt. Überspringt ein Team, gilt das nur für sein Gerät: Es sieht das Schlussbild mit leiser Musik, bis der Film bei allen zu Ende ist. Die Spielleitung kann die Filme in der Lobby abschalten.

Die Musik ist Orchester- und Filmmusik von Scott Buckley, geschnitten auf die Höhepunkte im Bild. Dazu kommt je Film eine eigene Geräuschspur. Gehören Filme zusammen, läuft die Musik durch oder blendet über. Vor dem Spiel prüft jede Person den Ton mit „Musik testen“: beim Beitritt, im Warteraum und in der Lobby der Spielleitung. Dort und in jedem Film lässt sich die Musik für das eigene Gerät ein- und ausschalten, die Spielleitung kann das nicht für andere festlegen. Die Lautstärke regelt jede Person am Betriebssystem. Browser spielen Ton erst nach einem Klick auf der Seite: Wer während eines Films neu lädt, hört ihn erst nach dem nächsten Klick.

### Ereignis 2: Hüllenschaden

Der Einschlag hat die Abschirmung des Bordfunks aufgerissen, ein unbekannter Sender hört mit. Deshalb ist der Bauplan verschlüsselt und der Code geht einen anderen Weg. Zerstört ist auch die direkte Leitung von Maschinenraum zu Labor, Antrieb und Versorgung.

- **Brücke** sieht Zielbild, Bauplan und Entschlüsselungscode. Sie sendet den Plan an Maschinenraum und nennt den Code auf getrenntem Weg.
- **Maschinenraum** stellt den Code ein. Jeder der 25 Codes ergibt einen Plan, der echt aussieht, aber nur einer ist richtig. Durchprobieren hilft deshalb nicht. Im Plan stehen nur neutrale Nummern wie „Modul 07“.
- **Ein Modul pro Funkspruch:** Im Funk des Spiels gibt Maschinenraum je Nachricht nur ein Modul durch, egal an wen. Das nächste geht erst hinaus, wenn der Empfänger oder die Spielleitung geantwortet hat. So kommt nie der ganze Plan auf einmal an. Rückfragen ohne Maße sind immer möglich. Das Spiel erkennt Module an Nummern, Formen und der Zahl der Maße (`modulesInText` in `src/game/status.ts`). Bei externer Kommunikation gilt die Regel nur als Ansage.
- **Kommunikationsdeck** hat als Einziges die Verteilerliste: welche Werkbank welches Modul baut. Es gibt Form und Maße von Maschinenraum dorthin weiter. Im Funk des Spiels kann Maschinenraum die drei Werkstätten nicht direkt anschreiben, bis das Hitzeschild sitzt. Bei externer Kommunikation wirkt nur die Verteilerliste.
- **Labor, Antrieb und Versorgung** zeichnen ihre Teile am Schneidetisch: Ecken setzen, ziehen, Seitenlängen und Winkel ablesen, ausschneiden. Bis 1 mm Abweichung ist erlaubt, Lage und Drehung sind egal.
- **Außeneinsatz** baut die Teile ein. Falsch geschnittene Teile sieht nur er, er weist sie zurück.
- **Schiffswerte:** Die Hülle verliert zu Beginn 20 % (`E2_IMPACT_HULL`). Uhr und Sauerstoffverlust beginnen erst, wenn die Brücke „Bauplan senden, Spiel beginnen“ drückt. 30 Minuten danach ist der Sauerstoff bei 0. Er bleibt stehen, sobald das Hitzeschild repariert ist. Filme und Pausen zählen nicht mit.
- **Kein Sauerstoff mehr:** Bei 0 % wählt die Spielleitung unter „Ablauf“, in jedem Ereignis: 10, 25 oder 50 % nachgeben oder das Spiel beenden. Beim Beenden folgen der Film des Scheiterns, der Abspann und „Lessons Learned“.

### Ereignis 3: Ionensturm und Asteroidenfeld

- **Brücke** sieht als Einzige die Karte. Sie gibt Antrieb die Richtung und Versorgung die Zahl der Felder, beides nur per Emoji.
- **Versorgung** lädt den Schub mit +1, +3 oder +5 Energie, auch kombiniert. **Antrieb** zündet ihn mit einem Klick, und das Schiff fliegt genau so viele Felder in die gewählte Richtung. Ein Schub, der aus dem Feld führen würde, wird abgelehnt und kostet nichts.
- **Labor** wertet die Sensordaten aus und meldet die Sturmsektoren (A bis F). Die Brücke sieht die gemeldeten Sektoren violett, ob die Meldung stimmt oder nicht. Das Labor kann die Meldung korrigieren. Ob sie stimmt, sieht nur die Spielleitung: in der Konsole unter dem Briefing und in der Brückenkarte unter „Rollenansichten und Lösungen“.
- **Asteroid getroffen:** Hülle −5 %, alle sehen einen roten Rahmen mit dem Hinweis. **Sturmfeld:** Das Schiff bleibt im ersten Sturmfeld stehen, der restliche Schub ist verloren, Moral −3 %, alle sehen einen violetten Rahmen.
- **Funkmast und Schaltpult:** Suchbilder mit je 9 kleinen Abweichungen. Ein Fehlklick sperrt das Bild für 4 Sekunden. Sind alle Schäden gefunden, kann der Funkmast wieder repariert werden.
- **Kommunikationsdeck** informiert die Crew mit einer Emoji-Meldung über den Funk rechts an „Alle“.

### Konsole der Spielleitung

Rechts steht der Funk, direkt darunter die Karte „Ablauf“ mit „Weiter“ und „Pausieren“. Meldungen von außen spielt die Spielleitung im Funk ein: Sie ändert dazu das Feld „Absender“, zum Beispiel auf „Unbekannter Sender“. In Ereignis 6 gibt es dort Vorlagen für Falschmeldungen.

### Funk und Verbindung

- Die Empfängerliste zeigt zu jeder Organisation die Rollen und ob sie gerade verbunden ist.
- Eine Nachricht bleibt im Eingabefeld, bis sie im Funk steht. Kommt sie nicht an oder lehnt das Spiel sie ab, steht der Grund darüber. Das Spiel sendet nie von selbst neu.
- Reißt eine Verbindung kurz ab, meldet sich das Team innerhalb weniger Sekunden von selbst neu an. Dasselbe Team darf in mehreren Tabs offen sein, alle senden und empfangen.
- Zwei verschiedene Teams im selben Browser gehen nur mit `?net=local` (siehe unten) oder einem zusätzlichen Inkognito-Fenster.

### Wenn der Spielleiter-Browser zugeht

Der Browser des Spielleiters hält den Spielstand und speichert jede Änderung sofort in der IndexedDB. Beim Schließen fragt er nach.

1. Dieselbe Seite im **selben Browser auf demselben Gerät** öffnen und unter „Spiel fortsetzen“ das Spiel wählen.
2. Die Teams verbinden sich von selbst neu. Sie müssen nichts tun, solange ihre Seite offen bleibt.
3. Das Spiel steht ab dem Moment der Unterbrechung still. Die Spielleitung drückt „Fortsetzen“, wenn alle wieder da sind. Timer und Reaktor-Neustart laufen dann dort weiter, wo sie standen.

Der Spielstand liegt nur in diesem Browser. Ein privates Fenster löscht ihn beim Schließen, nutzt es deshalb nicht. Für einen Gerätewechsel oder als Sicherung gibt es in der Konsole „Spielstand als Datei sichern“. Die Datei lässt sich auf der Startseite wieder laden.

## Technik

- **Vernetzung:** WebRTC mit [Trystero](https://github.com/dmotz/trystero). Öffentliche Nostr-Relays dienen nur dem Verbindungsaufbau. Die Spieldaten laufen verschlüsselt direkt zwischen den Browsern.
- **Spielstand:** IndexedDB. Der Host speichert den Spielstand, Teams ihre Zugangsdaten und letzte Ansicht.
- **Geheimnisse:** Der Host sendet jedem Team nur die Daten seiner Rollen (`src/game/projection.ts`). Die Inhalte liegen aber im ausgelieferten JavaScript. Wer die Entwicklertools nutzt, kann sie finden.

### Wenn ein Netz WebRTC blockiert

Ein TURN-Relay leitet die Daten weiter, wenn direkte Verbindungen nicht möglich sind. Dafür beim Build die Zugangsdaten eines TURN-Anbieters setzen:

```bash
VITE_TURN_CONFIG='[{"urls":"turn:turn.example.org:3478","username":"name","credential":"geheim"}]' npm run build
```

Die Zugangsdaten stehen danach im ausgelieferten JavaScript. Nutzt deshalb zeitlich begrenzte Zugänge.

## Inhalte ändern

Alle Texte, Rätsel, die Karte, die Geräte und die Sprüche für Ereignis 6 stehen in `src/game/content/flugZumMars.ts`. Nach Änderungen an Rätseln `npm test` ausführen. Die Tests prüfen unter anderem, ob die Karte einen sicheren Weg hat und die Summen stimmen.

Sektoren-Codes stehen in `SECTOR_CODES` und müssen zu den Fragmenten in `E7_FRAGMENTS` passen.

Die Texte der Filme stehen in `src/game/content/cutscenes.ts`, die Schrift über den Filmen in `src/ship/FilmTexts.tsx`. Jeder Film ist eine Datei in `src/film3d/scenes/`. Gemeinsame Bausteine liegen daneben: Schiff (`ares1.ts`), Startplatz (`pad.ts`), Innenräume (`interior.ts`), Crew (`people.ts`), Mars (`marsland.ts`), Effekte (`effects.ts`, `particles.ts`). Welche Aufnahme zu welchem Film gehört, steht in `src/ship/recordings.ts`. Bild und Ton teilen sich die Zeitmarken in `src/ship/cues.ts`.

Die Seite `filmares.html` zeigt alle Filme zu „Flug zum Mars“ ohne laufende Übung (`src/screens/FilmGallery.tsx`). Sie wird mit ausgeliefert, ist im Spiel aber nicht verlinkt, weil sie den Ablauf verrät. Bekommt ein weiteres Spiel Filme, erhält es eine eigene Seite, eingetragen in `vite.config.ts`. Nur mit `npm run dev` zeigt `/filmares.html?film=impact&t=12` das reine Bild ab der gewünschten Sekunde. Geräte ohne Grafikkarte oder mit reduzierter Bewegung sehen Standbilder aus `src/assets/standbilder/`. Ruckelt der Film, senkt das Spiel die Bildqualität von selbst.

## Fremde Werke

Diese Werke erscheinen auch im Abspann und auf der Startseite unter „Mitwirkende und Lizenzen“ (Liste in `src/game/content/credits.ts`). Wer CC-BY-Werke austauscht oder ergänzt, muss die Nennung dort mitziehen.

| Datei | Werk | Von | Lizenz |
|---|---|---|---|
| `ton/musik-titel.mp3` | [Starfire](https://www.scottbuckley.com.au/library/starfire/), ab 2:40,7 | Scott Buckley | CC BY 4.0 |
| `ton/musik-start.mp3` | [Vanguard](https://www.scottbuckley.com.au/library/vanguard/), ab 1:00,1 | Scott Buckley | CC BY 4.0 |
| `ton/musik-einschlag.mp3` | [Terminus](https://www.scottbuckley.com.au/library/terminus/), ab 0:20,7 | Scott Buckley | CC BY 4.0 |
| `ton/musik-reparatur.mp3` | [The Climb](https://www.scottbuckley.com.au/library/the-climb/), ab 1:38,2 | Scott Buckley | CC BY 4.0 |
| `ton/musik-sturm.mp3` | [Red](https://www.scottbuckley.com.au/library/red/), ab 1:33,0 | Scott Buckley | CC BY 4.0 |
| `ton/musik-asteroiden.mp3` | [Simulacra](https://www.scottbuckley.com.au/library/simulacra/), ab 1:24,0 | Scott Buckley | CC BY 4.0 |
| `ton/musik-schuessel.mp3` | [Simulacra](https://www.scottbuckley.com.au/library/simulacra/), ab 0:44,5 | Scott Buckley | CC BY 4.0 |
| `ton/musik-funk.mp3` | [Discovery](https://www.scottbuckley.com.au/library/discovery/), ab 1:22,9 | Scott Buckley | CC BY 4.0 |
| `ton/musik-ueberlastung.mp3` | [Juggernaut](https://www.scottbuckley.com.au/library/juggernaut/), ab 2:05,5 | Scott Buckley | CC BY 4.0 |
| `ton/musik-reaktor.mp3` | [Nightfall](https://www.scottbuckley.com.au/library/nightfall/), ab 0:05,2 | Scott Buckley | CC BY 4.0 |
| `ton/musik-neustart.mp3` | [Nightfall](https://www.scottbuckley.com.au/library/nightfall/), ab 2:01,6 | Scott Buckley | CC BY 4.0 |
| `ton/musik-bruecke.mp3` | [Emergent](https://www.scottbuckley.com.au/library/emergent/), ab 1:12,2 | Scott Buckley | CC BY 4.0 |
| `ton/musik-landung.mp3` | [Victor Lux](https://www.scottbuckley.com.au/library/victor-lux/), ab 0:04,6 | Scott Buckley | CC BY 4.0 |
| `ton/musik-abspann.mp3` | [Victor Lux](https://www.scottbuckley.com.au/library/victor-lux/), ab 2:54,5 | Scott Buckley | CC BY 4.0 |
| `ton/musik-scheitern.mp3` | [Penumbra](https://www.scottbuckley.com.au/library/penumbra/), ab 0:20,6 | Scott Buckley | CC BY 4.0 |
| `ton/musik-warten.mp3` | [The Spaces Between](https://www.scottbuckley.com.au/library/the-spaces-between/), ab 0:40 als Schleife | Scott Buckley | CC BY 4.0 |
| `ton/geraeusche-*.mp3` | Gemischt aus [Rocket Launch](https://opengameart.org/content/rocket-launch), [25 CC0 bang / firework SFX](https://opengameart.org/content/25-cc0-bang-firework-sfx), [50 CC0 Sci-Fi SFX](https://opengameart.org/content/50-cc0-sci-fi-sfx), [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx), [Muffled Distant Explosion](https://opengameart.org/content/muffled-distant-explosion) und erzeugten Tönen | qubodup, rubberduck, NenadSimic | CC0 |
| `texturen/*.webp` | [Solar Textures](https://www.solarsystemscope.com/textures/), verkleinert | Solar System Scope | CC BY 4.0 |

Alle Dateien liegen unter `src/assets/`. Die 3D-Darstellung nutzt [three.js](https://threejs.org) (MIT), die Schrift ist [Barlow](https://github.com/jpt/barlow) von Jeremy Tribby (SIL Open Font License 1.1). Die Bilder in `standbilder/` und `schiff/` sind aus den eigenen 3D-Szenen gerendert.

## Tests

```bash
npm test                                   # Spiellogik
npm run test:e2e                           # Kompletter Durchlauf im installierten Chrome
REAL_NET=1 npm run test:e2e -- realNetwork # Echte WebRTC-Verbindung, braucht Internet
BASE_URL=https://paul6552.github.io/Notfall-Krisenspiele/ REAL_NET=1 npm run test:e2e -- realNetwork # Gegen die Live-Seite
```

Den Test mit echter Verbindung gegen den Build laufen lassen (`npm run build`, dann `npx vite preview` und dessen Adresse als `BASE_URL`). Im Entwicklungsmodus startet React jede Verbindung doppelt, das Verbinden dauert dann lange oder scheitert.

Vite erlaubt je Projekt nur einen Entwicklungsserver. Läuft `npm run dev` schon, nutzen die Browser-Tests ihn mit `BASE_URL=http://localhost:5173 npm run test:e2e`.

Für Probeläufe auf einem Rechner: `?net=local` an die Adresse anhängen (`http://localhost:5173/?net=local#/`). Dann verbinden sich mehrere Tabs desselben Browsers ohne Internet.
