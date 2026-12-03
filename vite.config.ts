import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Base pour GitHub Pages (project pages) : https://kokokrk.github.io/GAG-Gambling-Alcool-Games/
export default defineConfig({
  base: '/GAG-Gambling-Alcool-Games/',
  plugins: [react()],
})
