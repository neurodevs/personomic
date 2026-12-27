import { test, assert } from '@neurodevs/node-tdd'
import { act, render, screen } from '@testing-library/react'

import MissingDataAlert, {
    WatchedStream,
} from '../../../ui/components/MissingDataAlert'
import { setEverySecond } from '../../../ui/components/RecordPathFields'
import { setClock } from '../../../ui/components/StreamMonitor'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class MissingDataAlertTest extends AbstractPackageTest {
    private static nowMs = 0
    private static tick: () => void

    private static readonly eeg: WatchedStream = {
        port: 1,
        deviceLabel: 'Muse 2',
        name: 'EEG',
        maxMsUntilSaved: 6000,
    }
    private static readonly ppg: WatchedStream = {
        port: 2,
        deviceLabel: 'Muse 2',
        name: 'PPG',
        maxMsUntilSaved: 6000,
    }

    protected static async beforeEach() {
        await super.beforeEach()

        this.nowMs = 0
        this.tick = () => {}
        setClock(() => this.nowMs)
        setEverySecond((callback) => {
            this.tick = callback
            return () => (this.tick = () => {})
        })
    }

    @test()
    protected static async warnsWhenDataNeverArrivesFor5Seconds() {
        const seconds = this.watch(() => [this.eeg])

        assert.isEqualDeep(
            { before: seconds(4), after: seconds(1) },
            { before: undefined, after: noDataFrom('Muse 2') },
            'Did not warn when data never arrives!'
        )
    }

    @test()
    protected static async warnsWhenDataStopsFor5SecondsUntilItReturns() {
        let arrivedAtMs: number | undefined = 0
        const seconds = this.watch(() => [{ ...this.eeg, arrivedAtMs }])

        const before = seconds(4)
        const stopped = seconds(1)
        arrivedAtMs = 5500

        assert.isEqualDeep(
            { before, stopped, returned: seconds(1) },
            {
                before: undefined,
                stopped: noDataFrom('Muse 2'),
                returned: undefined,
            },
            'Did not warn while data is stopped!'
        )
    }

    @test()
    protected static async namesOnlyTheStreamsThatAreMissing() {
        const seconds = this.watch(() => [
            this.eeg,
            { ...this.ppg, arrivedAtMs: this.nowMs },
            { ...this.eeg, port: 3, deviceLabel: 'Zephyr BioHarness 3' },
        ])

        assert.isEqual(
            seconds(10),
            noDataFrom('Muse 2 (EEG), Zephyr BioHarness 3.0'),
            'Did not name only the streams that are missing!'
        )
    }

    @test()
    protected static async warnsWhenArrivingDataIsNotSavedWithinItsLimit() {
        const seconds = this.watch(() => [
            { ...this.eeg, arrivedAtMs: this.nowMs, isBeingRecorded: false },
            { ...this.ppg, arrivedAtMs: this.nowMs, isBeingRecorded: true },
        ])

        assert.isEqualDeep(
            { before: seconds(6), after: seconds(1) },
            {
                before: undefined,
                after: 'Not being saved: Muse 2 (EEG). Click Stop, then Connect to start a new recording.',
            },
            'Did not warn when arriving data is not saved!'
        )
    }

    @test()
    protected static async doesNotWarnAboutSavingWithoutARecording() {
        const seconds = this.watch(() => [
            { ...this.eeg, arrivedAtMs: this.nowMs },
        ])

        assert.isUndefined(
            seconds(60),
            'Warned about saving without a recording!'
        )
    }

    @test()
    protected static async waitsAgainAfterTheComputerSlept() {
        let arrivedAtMs = 0
        const seconds = this.watch(() => [{ ...this.eeg, arrivedAtMs }])

        seconds(1)
        arrivedAtMs = this.nowMs
        this.nowMs += 60_000

        assert.isEqualDeep(
            { onWaking: seconds(1), later: seconds(5) },
            { onWaking: undefined, later: noDataFrom('Muse 2') },
            'Did not wait again after the computer slept!'
        )
    }

    private static watch(streams: () => WatchedStream[]) {
        const { rerender } = render(<MissingDataAlert streams={streams()} />)

        return (seconds: number) => {
            for (let i = 0; i < seconds; i++) {
                this.nowMs += 1000
                rerender(<MissingDataAlert streams={streams()} />)
                act(() => this.tick())
            }

            return screen.queryByRole('alert')?.textContent ?? undefined
        }
    }
}

function noDataFrom(names: string) {
    return `No data from ${names}. Check that it is on, nearby and charged. If data does not return, click Stop, then Connect.`
}
