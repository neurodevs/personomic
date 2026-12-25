import { createPeakFindingAnswerer, PeakFindingRequest } from './peakFinders'

const answer = createPeakFindingAnswerer()
const workerScope = self as unknown as Worker

workerScope.addEventListener(
    'message',
    (event: MessageEvent<PeakFindingRequest>) =>
        workerScope.postMessage(answer(event.data))
)
