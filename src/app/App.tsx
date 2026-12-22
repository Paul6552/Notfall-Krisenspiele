import { ConnectionTest } from '../screens/ConnectionTest'
import { HostScreen } from '../screens/HostScreen'
import { Overview } from '../screens/Overview'
import { PlayScreen } from '../screens/PlayScreen'
import { Start } from '../screens/Start'
import { useDefaultBackdrop } from './backdrop'
import { HelpButton } from './HelpDialog'
import { useHashPath } from './router'

function Page({ path }: { path: string }) {
  const [, section, arg] = path.split('?')[0].split('/')
  if (section === 'uebungen') return <Overview teamCount={Number(new URLSearchParams(path.split('?')[1]).get('teams'))} />
  if (section === 'host' && arg) return <HostScreen key={arg} code={arg} />
  if (section === 'play' && arg) return <PlayScreen key={arg} code={arg} />
  if (section === 'verbindungstest') return <ConnectionTest />
  return <Start />
}

export function App() {
  const path = useHashPath()
  useDefaultBackdrop()
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M12 1.5C15 5 16.4 9 16.4 13L20 17.5V21L15.4 19H8.6L4 21V17.5L7.6 13C7.6 9 9 5 12 1.5Z" fill="#e7edf3" /><circle cx="12" cy="9.6" r="2" fill="#0b1118" /><path d="M10 20.2H14L12 23.5Z" fill="#f5b04c" /></svg>
          Krisenübung
        </a>
        <HelpButton />
      </header>
      <main>
        <Page path={path} />
      </main>
    </div>
  )
}
