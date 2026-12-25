import { setPeakFinderFactory } from '../components/StreamPlot'
import { findPeaksInWorker } from './peakFinders'

export default function findPeaksInTheBackground() {
    const worker = peakFindingWorkerUnlessRefused()

    if (worker) {
        setPeakFinderFactory(findPeaksInWorker(worker))
    }
}

function peakFindingWorkerUnlessRefused() {
    try {
        return new Worker(new URL('./peakFinding.worker.ts', import.meta.url), {
            type: 'module',
        })
    } catch {
        return undefined
    }
}
