import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// base './' + Hash-Routing: die Seite läuft auf jedem statischen Hosting, auch in Unterordnern.
export default defineConfig({
  base: './',
  plugins: [react()],
  // index.html ist die Krisenübung. Dazu kommt je Spiel eine Filmseite.
  build: { rolldownOptions: { input: ['index.html', 'filmares.html'] } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
