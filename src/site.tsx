import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './site/landing.css'

import LandingPage from './site/LandingPage'

const isDeployedAlone = import.meta.env.MODE === 'site'

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <LandingPage demoUrl={isDeployedAlone ? undefined : '/demo.html'} />
    </StrictMode>
)
