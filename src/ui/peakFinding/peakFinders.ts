import PpgPeakDetector, {
    PpgDetector,
} from '@neurodevs/node-biosignal-processing/build/impl/PpgPeakDetector.js'

export function findPeaksInThisThread(sampleRate: number): PeakFinder {
    const detector = PpgPeakDetector.Create({ sampleRate })

    return {
        find: (searches, onFound) =>
            onFound(
                searches.map((search) => peakTimestampsIn(search, detector))
            ),
    }
}

export function createPeakFindingAnswerer() {
    const detectorsBySampleRate = new Map<number, PpgDetector>()

    const detectorFor = (sampleRate: number) => {
        const detector =
            detectorsBySampleRate.get(sampleRate) ??
            PpgPeakDetector.Create({ sampleRate })
        detectorsBySampleRate.set(sampleRate, detector)
        return detector
    }

    return ({
        id,
        sampleRate,
        searches,
    }: PeakFindingRequest): PeakFindingReply => ({
        id,
        peakTimestamps: searches.map((search) =>
            peakTimestampsIn(search, detectorFor(sampleRate))
        ),
    })
}

export function findPeaksInWorker(
    worker: PeakFindingWorker
): PeakFinderFactory {
    let lastId = 0
    let hasFailed = false
    const unansweredById = new Map<number, Unanswered>()

    worker.addEventListener('message', ({ data }) => {
        const unanswered = unansweredById.get(data.id)
        unansweredById.delete(data.id)
        unanswered?.onAnswered(data.peakTimestamps)
    })

    worker.addEventListener('error', () => {
        hasFailed = true
        for (const unanswered of unansweredById.values()) {
            unanswered.onWorkerFailed()
        }
        unansweredById.clear()
    })

    return (sampleRate) => {
        let inThread: PeakFinder | undefined
        let isAsking = false
        let latestWaiting: Waiting | undefined

        const findInThread: PeakFinder['find'] = (searches, onFound) => {
            inThread ??= findPeaksInThisThread(sampleRate)
            inThread.find(searches, onFound)
        }

        const askNextWaiting = () => {
            isAsking = false
            const waiting = latestWaiting
            latestWaiting = undefined
            if (waiting) {
                find(waiting.searches, waiting.onFound)
            }
        }

        const ask: PeakFinder['find'] = (searches, onFound) => {
            isAsking = true
            const id = ++lastId

            unansweredById.set(id, {
                onAnswered: (peakTimestamps) => {
                    onFound(peakTimestamps)
                    askNextWaiting()
                },
                onWorkerFailed: () => {
                    findInThread(searches, onFound)
                    askNextWaiting()
                },
            })
            worker.postMessage({ id, sampleRate, searches })
        }

        const find: PeakFinder['find'] = (searches, onFound) => {
            if (hasFailed) {
                findInThread(searches, onFound)
            } else if (isAsking) {
                latestWaiting = { searches, onFound }
            } else {
                ask(searches, onFound)
            }
        }

        return { find }
    }
}

function peakTimestampsIn(
    { values, timestamps }: PeakSearch,
    detector: PpgDetector
) {
    if (values.length < 2) {
        return []
    }

    return detector.run(values, timestamps).peaks.map((peak) => peak.timestamp)
}

interface Unanswered {
    onAnswered: (peakTimestamps: number[][]) => void
    onWorkerFailed: () => void
}

interface Waiting {
    searches: PeakSearch[]
    onFound: (peakTimestamps: number[][]) => void
}

export interface PeakSearch {
    values: number[]
    timestamps: number[]
}

export interface PeakFinder {
    find(
        searches: PeakSearch[],
        onFound: (peakTimestamps: number[][]) => void
    ): void
}

export type PeakFinderFactory = (sampleRate: number) => PeakFinder

export interface PeakFindingRequest {
    id: number
    sampleRate: number
    searches: PeakSearch[]
}

export interface PeakFindingReply {
    id: number
    peakTimestamps: number[][]
}

export interface PeakFindingWorker {
    postMessage(request: PeakFindingRequest): void
    addEventListener(
        type: 'message' | 'error',
        listener: (event: { data: PeakFindingReply }) => void
    ): void
}
