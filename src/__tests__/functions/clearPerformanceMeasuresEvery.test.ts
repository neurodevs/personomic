import { test, assert } from '@neurodevs/node-tdd'

import clearPerformanceMeasuresEvery from '../../functions/clearPerformanceMeasuresEvery'
import AbstractPackageTest from '../AbstractPackageTest'

export default class ClearPerformanceMeasuresEveryTest extends AbstractPackageTest {
    private static numClears: number
    private static stop?: () => void

    private static timeline = {
        clearMeasures: () => {
            this.numClears++
        },
    }

    protected static async beforeEach() {
        await super.beforeEach()
        this.numClears = 0
    }

    protected static async afterEach() {
        this.stop?.()
        await super.afterEach()
    }

    @test()
    protected static async clearsMeasuresOverAndOver() {
        this.stop = clearPerformanceMeasuresEvery(10, this.timeline)

        await this.wait(45)

        assert.isTrue(
            this.numClears >= 2,
            'Did not clear measures over and over!'
        )
    }

    @test()
    protected static async stopsClearingWhenStopped() {
        clearPerformanceMeasuresEvery(10, this.timeline)()

        await this.wait(45)

        assert.isEqual(this.numClears, 0, 'Did not stop clearing when stopped!')
    }
}
