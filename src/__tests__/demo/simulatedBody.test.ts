import { test, assert } from '@neurodevs/node-tdd'

import {
    blinkAt,
    driftAt,
    heartbeatTimeAt,
    motionAt,
} from '../../demo/simulatedBody'
import AbstractPackageTest from '../AbstractPackageTest'

export default class SimulatedBodyTest extends AbstractPackageTest {
    @test()
    protected static async keepsHeartRateBetweenAboutFiftyFiveAndEighty() {
        const rates = this.beatsPerMinuteOverTenMinutes()

        assert.isTrue(
            rates.every((rate) => rate >= 55 && rate <= 80),
            `Heart rate left 55-80 bpm: ${rates.join(', ')}!`
        )
    }

    @test()
    protected static async changesHeartRateFromMinuteToMinute() {
        const rates = this.beatsPerMinuteOverTenMinutes()

        assert.isTrue(
            Math.max(...rates) - Math.min(...rates) >= 4,
            `Heart rate barely changed from minute to minute: ${rates.join(', ')}!`
        )
    }

    @test()
    protected static async variesTheTimeBetweenBeats() {
        const gaps = this.secondsBetweenBeats(60)
        const successiveDiffs = gaps
            .slice(1)
            .map((gap, i) => Math.abs(gap - gaps[i]))

        assert.isTrue(
            Math.max(...successiveDiffs) >= 0.02,
            'Did not vary the time between beats!'
        )
    }

    @test()
    protected static async movesNowAndThen() {
        const moving = this.fractionOfTenMinutes((t) => motionAt(t) !== 0)

        assert.isTrue(
            moving > 0.005 && moving < 0.1,
            `Moved ${(moving * 100).toFixed(1)}% of the time instead of now and then!`
        )
    }

    @test()
    protected static async blinksAtIrregularIntervals() {
        const blinkTimes = this.peakTimesOf((t) => -blinkAt(t, 1), 120, 50)
        const gaps = blinkTimes.slice(1).map((time, i) => time - blinkTimes[i])

        assert.isTrue(
            blinkTimes.length >= 15 &&
                blinkTimes.length <= 50 &&
                Math.max(...gaps) - Math.min(...gaps) > 1,
            `Did not blink at irregular intervals: ${blinkTimes.length} blinks!`
        )
    }

    @test()
    protected static async driftsSlowly() {
        const values = Array.from({ length: 600 }, (_, second) =>
            driftAt(second, 0)
        )
        const biggestStep = Math.max(
            ...values.slice(1).map((value, i) => Math.abs(value - values[i]))
        )

        assert.isTrue(
            Math.max(...values) - Math.min(...values) > 0.5 &&
                biggestStep < 0.2,
            'Did not drift slowly!'
        )
    }

    @test()
    protected static async givesTheSameBodyEachTimeItIsAsked() {
        assert.isEqualDeep(
            [heartbeatTimeAt(123.4), motionAt(321), driftAt(55, 2)],
            [heartbeatTimeAt(123.4), motionAt(321), driftAt(55, 2)],
            'Gave a different body when asked again!'
        )
    }

    private static beatsPerMinuteOverTenMinutes() {
        const beats = this.beatTimesUntil(600)

        return Array.from(
            { length: 10 },
            (_, minute) =>
                beats.filter((t) => t >= minute * 60 && t < (minute + 1) * 60)
                    .length
        )
    }

    private static secondsBetweenBeats(seconds: number) {
        const beats = this.beatTimesUntil(seconds)
        return beats.slice(1).map((time, i) => time - beats[i])
    }

    private static beatTimesUntil(seconds: number) {
        const beats: number[] = []
        const step = 0.002
        let previous = Math.floor(heartbeatTimeAt(0) * 1.1)

        for (let t = step; t < seconds; t += step) {
            const beat = Math.floor(heartbeatTimeAt(t) * 1.1)

            if (beat !== previous) {
                beats.push(t)
                previous = beat
            }
        }

        return beats
    }

    private static fractionOfTenMinutes(isTrueAt: (t: number) => boolean) {
        const numSteps = 600 * 20
        let count = 0

        for (let i = 0; i < numSteps; i++) {
            count += Number(isTrueAt(i / 20))
        }

        return count / numSteps
    }

    private static peakTimesOf(
        valueAt: (t: number) => number,
        seconds: number,
        threshold: number
    ) {
        const step = 0.01
        const times: number[] = []

        for (let t = step; t < seconds; t += step) {
            const [before, now, after] = [
                valueAt(t - step),
                valueAt(t),
                valueAt(t + step),
            ]

            if (now > threshold && now > before && now >= after) {
                times.push(t)
            }
        }

        return times
    }
}
