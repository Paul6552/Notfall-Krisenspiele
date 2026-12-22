/** Einstieg der Filmseite zu „Flug zum Mars“ (filmares.html). */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { FilmGallery } from './screens/FilmGallery'
import './fonts'
import './styles.css'

const root = document.getElementById('root')!
if (import.meta.env.DEV && location.search) {
  // Nur beim Entwickeln: ?film=launch&t=12 zeigt das reine Bild ab einer Sekunde.
  root.innerHTML = '<canvas style="position:fixed;inset:0;width:100vw;height:100vh;display:block"></canvas>'
  void import('./film3d/preview')
} else {
  createRoot(root).render(<StrictMode><FilmGallery /></StrictMode>)
}
