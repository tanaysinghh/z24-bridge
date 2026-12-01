import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Shell from './Shell.tsx'
import { FORCE_REDUCED } from './hooks'

if (FORCE_REDUCED) document.documentElement.classList.add('reduce-motion')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Shell />
  </StrictMode>,
)
