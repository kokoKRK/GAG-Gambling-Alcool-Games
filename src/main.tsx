import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applyTvModeClass } from './lib/tvMode'
import './styles/tokens.css'
import './styles/tv.css'

applyTvModeClass()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
