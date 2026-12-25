import { test, assert } from '@neurodevs/node-tdd'

import FakePeakFindingWorker from '../../../testDoubles/PeakFindingWorker/FakePeakFindingWorker'
import FakePpgDetector from '../../../testDoubles/PpgDetector/FakePpgDetector'
import {
    createPeakFindingAnswerer,
    findPeaksInThisThread,
    findPeaksInWorker,
    PeakFinderFactory,
    PeakSearch,
} from '../../../ui/peakFinding/peakFinders'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class PeakFindersTest extends AbstractPackageTest {
    private static worker: FakePeakFindingWorker
    private static finderFor: PeakFinderFactory
    private static found: number[][][]

    protected static async beforeEach() {
        await super.beforeEach()
        this.worker = new FakePeakFindingWorker()
        this.finderFor = findPeaksInWorker(this.worker)
        this.found = []
    }

    @test()
    protected static async findsPeaksInThisThreadWithItsSampleRate() {
        FakePpgDetector.peakTimestamps = [1, 2]

        findPeaksInThisThread(64).find([this.search], this.collectFound)

        assert.isEqualDeep(
            [this.found, FakePpgDetector.callsToConstructor],
            [[[[1, 2]]], [{ sampleRate: 64 }]],
            'Did not find peaks in this thread with its sample rate!'
        )
    }

    @test()
    protected static async findsNoPeaksInFewerThanTwoValues() {
        FakePpgDetector.peakTimestamps = [1]

        findPeaksInThisThread(64).find(
            [{ values: [1], timestamps: [0] }],
            this.collectFound
        )

        assert.isEqualDeep(
            [this.found, FakePpgDetector.callsToRun.length],
            [[[[]]], 0],
            'Did not find no peaks in fewer than two values!'
        )
    }

    @test()
    protected static async answersEachSearchOfAWorkerRequest() {
        FakePpgDetector.peakTimestamps = [1]
        const answer = createPeakFindingAnswerer()

        assert.isEqualDeep(
            answer({
                id: 7,
                sampleRate: 64,
                searches: [this.search, this.search],
            }),
            { id: 7, peakTimestamps: [[1], [1]] },
            'Did not answer each search of a worker request!'
        )
    }

    @test()
    protected static async keepsOneDetectorPerSampleRateWhenAnswering() {
        const answer = createPeakFindingAnswerer()

        answer({ id: 1, sampleRate: 64, searches: [this.search] })
        answer({ id: 2, sampleRate: 64, searches: [this.search] })
        answer({ id: 3, sampleRate: 256, searches: [this.search] })

        assert.isEqualDeep(
            FakePpgDetector.callsToConstructor,
            [{ sampleRate: 64 }, { sampleRate: 256 }],
            'Did not keep one detector per sample rate when answering!'
        )
    }

    @test()
    protected static async asksTheWorkerWithItsSampleRate() {
        this.finderFor(64).find([this.search], this.collectFound)

        assert.isEqualDeep(
            this.worker.posted,
            [{ id: 1, sampleRate: 64, searches: [this.search] }],
            'Did not ask the worker with its sample rate!'
        )
    }

    @test()
    protected static async passesOnPeaksOnceTheWorkerAnswers() {
        this.finderFor(64).find([this.search], this.collectFound)
        const foundBeforeAnswer = this.found.length

        this.worker.answer({ id: 1, peakTimestamps: [[3, 4]] })

        assert.isEqualDeep(
            [foundBeforeAnswer, this.found],
            [0, [[[3, 4]]]],
            'Did not pass on peaks once the worker answered!'
        )
    }

    @test()
    protected static async asksOneAtATimeKeepingOnlyTheLatestSearch() {
        const finder = this.finderFor(64)
        const searchOf = (latest: number) => ({
            values: [0, 1],
            timestamps: [latest - 1, latest],
        })

        finder.find([searchOf(1)], this.collectFound)
        finder.find([searchOf(2)], this.collectFound)
        finder.find([searchOf(3)], this.collectFound)
        const postedWhileBusy = this.worker.posted.length

        this.worker.answer({ id: 1, peakTimestamps: [[1]] })

        assert.isEqualDeep(
            [postedWhileBusy, this.worker.posted[1].searches, this.found],
            [1, [searchOf(3)], [[[1]]]],
            'Did not ask one at a time, keeping only the latest search!'
        )
    }

    @test()
    protected static async letsEachFinderAskOnItsOwn() {
        this.finderFor(64).find([this.search], this.collectFound)
        this.finderFor(64).find([this.search], this.collectFound)

        assert.isEqual(
            this.worker.posted.length,
            2,
            'Did not let each finder ask on its own!'
        )
    }

    @test()
    protected static async findsPeaksInThisThreadOnceTheWorkerFails() {
        FakePpgDetector.peakTimestamps = [5]
        const finder = this.finderFor(64)
        finder.find([this.search], this.collectFound)

        this.worker.fail()
        finder.find([this.search], this.collectFound)

        assert.isEqualDeep(
            [this.found, this.worker.posted.length],
            [[[[5]], [[5]]], 1],
            'Did not find peaks in this thread once the worker failed!'
        )
    }

    private static readonly search: PeakSearch = {
        values: [0, 1, 0],
        timestamps: [0, 0.5, 1],
    }

    private static collectFound = (peakTimestamps: number[][]) => {
        this.found.push(peakTimestamps)
    }
}
