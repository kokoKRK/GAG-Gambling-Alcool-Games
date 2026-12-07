import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Sur GitHub Actions → project pages ; en local → racine.
const base = process.env.GITHUB_ACTIONS === 'true' ? '/GAG-Gambling-Alcool-Games/' : '/'

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    host: true, // accessible depuis Google TV sur le réseau local
    port: 5173,
  },
})
