import {
    PeakFindingReply,
    PeakFindingRequest,
    PeakFindingWorker,
} from '../../ui/peakFinding/peakFinders'

export default class FakePeakFindingWorker implements PeakFindingWorker {
    public posted: PeakFindingRequest[] = []

    private target = new EventTarget()

    public postMessage(request: PeakFindingRequest) {
        this.posted.push(request)
    }

    public addEventListener(
        type: 'message' | 'error',
        listener: (event: { data: PeakFindingReply }) => void
    ) {
        this.target.addEventListener(type, (event) =>
            listener(event as unknown as { data: PeakFindingReply })
        )
    }

    public answer(reply: PeakFindingReply) {
        this.target.dispatchEvent(
            Object.assign(new Event('message'), { data: reply })
        )
    }

    public fail() {
        this.target.dispatchEvent(new Event('error'))
    }
}
