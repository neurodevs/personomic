import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './site/landing.css'

import LandingPage from './site/LandingPage'

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <LandingPage demoUrl={import.meta.env.DEV ? '/demo.html' : undefined} />
    </StrictMode>
)
