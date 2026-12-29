import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'uplot/dist/uPlot.min.css'
import './ui/styles.css'

import AutoStart, { recordingAMuseSAthena } from './demo/AutoStart'
import DemoWebSocket from './demo/DemoWebSocket'
import DevSettings from './demo/DevSettings'
import reloadWhenLeftIdle from './demo/reloadWhenLeftIdle'
import clearPerformanceMeasuresEvery from './functions/clearPerformanceMeasuresEvery'
import TourPlayer, { TourBackend } from './demo/TourPlayer'
import tours from './demo/tours'
import watchWhetherOutOfSight from './demo/watchWhetherOutOfSight'
import App from './ui/App'
import { setClock, setWebSocketComponent } from './ui/components/StreamMonitor'
import findPeaksInTheBackground from './ui/peakFinding/findPeaksInTheBackground'

const fifteenMinutesMs = 15 * 60 * 1000

clearReactDevPerformanceTimelineEverySecond()
reloadWhenLeftIdle(fifteenMinutesMs)
findPeaksInTheBackground()

const realisticLatencyMs = DemoWebSocket.latencyMs

setWebSocketComponent(DemoWebSocket as unknown as typeof WebSocket)
setClock(() => DemoWebSocket.now())
watchWhetherOutOfSight((isOutOfSight) =>
    DemoWebSocket.setIsClockFrozen(isOutOfSight)
)
const demoStorage = keepTheAppsStorageOutOfTheDemo()

const demoBackend: TourBackend = {
    reset: () => {
        DemoWebSocket.reset()
        demoStorage.clear()
    },
    setIsInstant: (isInstant) => {
        DemoWebSocket.latencyMs = isInstant ? 0 : realisticLatencyMs
    },
}

const isAutoStarted = new URLSearchParams(location.search).has('autostart')

const isDeployedAlone = import.meta.env.MODE === 'demo'

const devSettings = isDeployedAlone ? undefined : (
    <DevSettings
        maxMinutes={() => DemoWebSocket.maxMinutesToSkip()}
        onGenerateMinutes={(minutes) =>
            DemoWebSocket.skipAhead(minutes * 60_000)
        }
    />
)

const app = (
    <App
        isDemo
        headerControls={devSettings}
        landingPageUrl={isDeployedAlone ? 'https://personomic.app/' : undefined}
    />
)

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        {isAutoStarted ? (
            <AutoStart steps={recordingAMuseSAthena}>{app}</AutoStart>
        ) : (
            <TourPlayer tours={tours} backend={demoBackend}>
                {app}
            </TourPlayer>
        )}
    </StrictMode>
)

function keepTheAppsStorageOutOfTheDemo() {
    const items = new Map<string, string>()

    const storage: Storage = {
        get length() {
            return items.size
        },
        key: (index) => [...items.keys()][index] ?? null,
        getItem: (key) => items.get(key) ?? null,
        setItem: (key, value) => void items.set(key, String(value)),
        removeItem: (key) => void items.delete(key),
        clear: () => items.clear(),
    }

    Object.defineProperty(window, 'localStorage', { value: storage })

    return storage
}

function clearReactDevPerformanceTimelineEverySecond() {
    if (import.meta.env.DEV) {
        clearPerformanceMeasuresEvery(1000)
    }
}
