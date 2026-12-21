import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './styles.css'

// La version de test n'a pas de service worker (elle n'est pas installée sur l'écran d'accueil)
if (import.meta.env.VITE_DEMO !== '1') registerSW({ immediate: true })

// Hauteur du clavier iOS, pour que les panneaux restent au-dessus (--kb dans styles.css)
const viewport = window.visualViewport
if (viewport) {
  const update = () => {
    const keyboard = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
    document.documentElement.style.setProperty('--kb', `${Math.round(keyboard)}px`)
  }
  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
  update()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
