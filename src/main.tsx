import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App, detectMode } from './App'
import './styles/global.css'

const mode = detectMode()
document.documentElement.classList.add(mode)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App mode={mode} />
  </StrictMode>,
)
