import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './lp.css'
import './lp-v3.css'
import { Landing } from './Landing'
import { startSmoothScroll } from './motion'
import { startSeats } from './oferta'
import { lpSound } from './state'
import { lpEvent, trackLandingScroll } from './track'
import { captureGrowthLanding } from '../analytics/growth'

startSeats()
trackLandingScroll()
lpEvent('lp_view')
captureGrowthLanding()
startSmoothScroll()

// Audio unlocks on the first interaction (it stays muted until the visitor turns it on).
window.addEventListener('pointerdown', () => lpSound.unlock(), { once: true, capture: true })

createRoot(document.getElementById('lp')!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
)
