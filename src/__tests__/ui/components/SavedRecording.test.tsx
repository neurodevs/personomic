import { test, assert } from '@neurodevs/node-tdd'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { RecordingReport } from '../../../functions/reportOnRecording'
import { setEverySecond } from '../../../ui/components/RecordPathFields'
import SavedRecording from '../../../ui/components/SavedRecording'
import { setClock } from '../../../ui/components/StreamMonitor'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class SavedRecordingTest extends AbstractPackageTest {
    private static nowMs = 0
    private static tick: () => void
    private static numHides = 0
    private static numReveals = 0
    private static numDeletes = 0

    protected static async beforeEach() {
        await super.beforeEach()

        this.nowMs = 0
        this.numHides = 0
        this.numReveals = 0
        this.numDeletes = 0
        this.tick = () => {}
        setClock(() => this.nowMs)
        setEverySecond((callback) => {
            this.tick = callback
            return () => (this.tick = () => {})
        })
    }

    @test()
    protected static async countsDownUntilItHides() {
        this.render()

        const atStart = this.countdown
        this.passMs(1000)
        const afterOneSecond = this.countdown
        this.passMs(28_000)

        assert.isEqualDeep(
            [atStart, afterOneSecond, this.countdown, this.numHides],
            ['hides in 30s', 'hides in 29s', 'hides in 1s', 0],
            'Did not count down!'
        )
    }

    @test()
    protected static async hidesAfter30SecondsHoweverFewTicksArrived() {
        this.render()

        this.passMs(1000)
        this.passMs(29_000)

        assert.isEqual(this.numHides, 1, 'Did not hide after 30 seconds!')
    }

    @test()
    protected static async keepLeavesOnlyThePathAndItsHideButton() {
        this.render()

        this.clickButton('Keep')
        this.passMs(60_000)

        assert.isEqualDeep(
            {
                countdown: this.countdown,
                buttons: screen
                    .getAllByRole('button')
                    .map(
                        (button) =>
                            button.getAttribute('aria-label') ??
                            button.textContent
                    ),
                numHides: this.numHides,
            },
            {
                countdown: undefined,
                buttons: ['/data/a.xdf', 'Hide saved path'],
                numHides: 0,
            },
            'Keep did not leave only the path and its hide button!'
        )
    }

    @test()
    protected static async canStillBeHiddenOnceKept() {
        this.render()

        this.clickButton('Keep')
        this.clickButton('Hide saved path')

        assert.isEqual(this.numHides, 1, 'Could not hide once kept!')
    }

    @test()
    protected static async deletesRecordingOnClickingDelete() {
        this.render()

        this.clickButton('Delete')

        assert.isEqual(this.numDeletes, 1, 'Did not delete the recording!')
    }

    @test()
    protected static async revealsRecordingOnClickingItsPath() {
        this.render()

        this.clickButton('/data/a.xdf')

        assert.isEqual(this.numReveals, 1, 'Did not reveal the recording!')
    }

    @test()
    protected static async keepsCountingWhileNotShown() {
        const { container, rerender } = this.render()

        rerender(this.element(false))
        this.passMs(10_000)
        const whileNotShown = container.textContent
        rerender(this.element(true))

        assert.isEqualDeep(
            [whileNotShown, this.countdown],
            ['', 'hides in 20s'],
            'Did not keep counting while not shown!'
        )
    }

    @test()
    protected static async doesNotAnnounceEverySecond() {
        this.render()

        assert.isEqual(
            screen.getByRole('status').textContent,
            'Saved to /data/a.xdf',
            'Would announce the countdown every second!'
        )
    }

    @test()
    protected static async saysWhenNoProblemsWereFound() {
        this.render({
            summary: '1:05, 4 streams',
            length: '1:05',
            deviceNames: [],
            problems: [],
            notes: [],
        })

        assert.isEqualDeep(
            this.reportLines,
            ['1:05, 4 streams. No problems found.'],
            'Did not say that no problems were found!'
        )
    }

    @test()
    protected static async listsProblemsThenNotes() {
        this.render({
            summary: '1:05, 4 streams',
            length: '1:05',
            deviceNames: [],
            problems: [
                { flag: 'No data', detail: 'No data from PPG.' },
                { flag: 'Cut short', detail: 'The file was cut short.' },
            ],
            notes: ['Timestamps run backwards.'],
        })

        assert.isEqualDeep(
            this.reportLines,
            [
                '1:05, 4 streams',
                'No data from PPG.',
                'The file was cut short.',
                'Timestamps run backwards.',
            ],
            'Did not list problems, then notes!'
        )
    }

    @test()
    protected static async showsNoReportWithoutOne() {
        this.render()

        assert.isEqualDeep(this.reportLines, [], 'Showed a report!')
    }

    private static render(report?: RecordingReport) {
        return render(this.element(true, report))
    }

    private static get reportLines() {
        return [
            ...document.querySelectorAll('.saved-recording__report > *'),
        ].map((line) => line.textContent)
    }

    private static element(isShown: boolean, report?: RecordingReport) {
        return (
            <SavedRecording
                path="/data/a.xdf"
                isShown={isShown}
                report={report}
                onReveal={() => this.numReveals++}
                onHide={() => this.numHides++}
                onDelete={() => this.numDeletes++}
            />
        )
    }

    private static passMs(ms: number) {
        this.nowMs += ms
        act(() => this.tick())
    }

    private static clickButton(name: string) {
        fireEvent.click(screen.getByRole('button', { name }))
    }

    private static get countdown() {
        return screen.queryByText(/^hides in/)?.textContent ?? undefined
    }
}
