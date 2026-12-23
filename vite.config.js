import { defineConfig } from 'vite'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  publicDir: 'public',
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        // classic.html and classic-team.html (the design before December 2026) stay in the
        // repo as the old copy but are left out of the build, so they are not on the live site.
        team: resolve(root, 'team.html'),
        support: resolve(root, 'support.html'),
        privacy: resolve(root, 'privacy.html'),
        terms: resolve(root, 'terms.html'),
        'no-ai-yet': resolve(root, 'no-ai-yet.html'),
        'hearth-login': resolve(root, 'hearth-login.html'),
        saas: resolve(root, 'saas.html'),
        book: resolve(root, 'book.html'),
      },
    },
  },
})
