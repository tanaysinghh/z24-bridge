import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { FORCE_REDUCED } from './hooks'

if (FORCE_REDUCED) document.documentElement.classList.add('reduce-motion')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
