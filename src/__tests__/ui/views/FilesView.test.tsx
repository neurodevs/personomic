import { test, assert } from '@neurodevs/node-tdd'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { RecordingReport } from '../../../functions/reportOnRecording'
import FakeWebSocket from '../../../testDoubles/WebSocket/FakeWebSocket'
import { setWebSocketComponent } from '../../../ui/components/StreamMonitor'
import FilesView, { ListedRecording } from '../../../ui/views/FilesView'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class FilesViewTest extends AbstractPackageTest {
    private static played: File[] = []

    protected static async beforeEach() {
        await super.beforeEach()

        setWebSocketComponent(FakeWebSocket as any)
        FakeWebSocket.resetTestDouble()
        this.played = []
        localStorage.clear()
    }

    @test()
    protected static async asksForRecordingsInTheChosenFolder() {
        localStorage.setItem('personomic.recordDirectory', '/data')
        this.render()
        act(() => this.socket?.open())

        assert.isEqualDeep(
            JSON.parse(String(FakeWebSocket.callsToSend[0]?.data ?? null)),
            { command: 'listRecordings', directory: '/data' },
            'Did not ask for recordings in the chosen folder!'
        )
    }

    @test()
    protected static async saysThatRecordingsAreBeingChecked() {
        this.render()

        assert.isTruthy(
            screen.queryByText('Checking recordings…'),
            'Did not say that recordings are being checked!'
        )
    }

    @test()
    protected static async showsEachRecording() {
        this.renderWith([
            this.recording({
                fileName: 'tilt_2026-10-30_00-35-33.xdf',
                sizeBytes: 908_518,
                report: this.report({
                    length: '3:38',
                    deviceNames: [
                        'Muse S Gen 1',
                        'Zephyr BioHarness 3',
                        'Zephyr BioHarness 3',
                    ],
                }),
            }),
        ])

        assert.isEqualDeep(
            this.rows,
            [
                [
                    'tilt~/Personomic/Sessions',
                    dateText(new Date(2026, 9, 30, 0, 35, 33)),
                    '3:38',
                    'Muse S Gen 1, Zephyr BioHarness 3.0 ×2',
                    '909 KB',
                    'No problems',
                ],
            ],
            'Did not show the recording!'
        )
    }

    @test()
    protected static async showsNewestRecordingFirst() {
        this.renderWith([
            this.recording({ fileName: 'old_2026-10-07_10-00-00.xdf' }),
            this.recording({
                fileName: 'renamed.xdf',
                modifiedAtMs: new Date(2026, 9, 8).getTime(),
            }),
            this.recording({ fileName: 'new_2026-10-09_10-00-00.xdf' }),
        ])

        assert.isEqualDeep(
            this.names,
            ['new', 'renamed', 'old'],
            'Did not show newest recording first!'
        )
    }

    @test()
    protected static async flagsProblemsAndExplainsThemOnClick() {
        this.renderWith([
            this.recording({
                report: this.report({
                    problems: [
                        { flag: 'Gaps', detail: 'Gaps in ECG.' },
                        { flag: 'Cut short', detail: 'It was cut short.' },
                    ],
                    notes: ['Timestamps run backwards.'],
                }),
            }),
        ])

        const flags = [...document.querySelectorAll('.files__flag')].map(
            (flag) => flag.textContent
        )
        const before = this.details
        const button = screen.getByRole('button', { name: /Gaps/ })
        fireEvent.click(button)
        const opened = this.details
        fireEvent.click(button)

        assert.isEqualDeep(
            { flags, before, opened, closed: this.details },
            {
                flags: ['Gaps', 'Cut short'],
                before: [],
                opened: [
                    'Gaps in ECG.',
                    'It was cut short.',
                    'Timestamps run backwards.',
                ],
                closed: [],
            },
            'Did not flag problems and explain them on click!'
        )
    }

    @test()
    protected static async opensNotesOfRecordingWithoutProblems() {
        this.renderWith([
            this.recording({
                report: this.report({ notes: ['Timestamps run backwards.'] }),
            }),
        ])

        fireEvent.click(screen.getByRole('button', { name: /No problems/ }))

        assert.isEqualDeep(
            this.details,
            ['Timestamps run backwards.'],
            'Did not open notes!'
        )
    }

    @test()
    protected static async countsRecordingsAndCanHideEmptyOnes() {
        const empty = this.report({
            problems: [{ flag: 'Empty', detail: 'No data recorded.' }],
        })
        this.renderWith([
            this.recording({ fileName: 'a.xdf' }),
            this.recording({ fileName: 'b.xdf', report: empty }),
            this.recording({
                fileName: 'c.xdf',
                report: this.report({
                    problems: [{ flag: 'Gaps', detail: 'Gaps in ECG.' }],
                }),
            }),
        ])

        const summary = document.querySelector('.files__summary')?.textContent
        fireEvent.click(screen.getByRole('checkbox', { name: 'Hide empty' }))

        assert.isEqualDeep(
            { summary, names: this.names },
            {
                summary: '3 recordings, 1 with problems, 1 empty',
                names: ['a', 'c'],
            },
            'Did not count recordings and hide empty ones!'
        )
    }

    @test()
    protected static async doesNotJudgeTheOngoingRecording() {
        this.renderWith([
            this.recording({ isBeingRecorded: true, report: undefined }),
        ])

        assert.isEqual(
            this.rows[0]?.at(-1),
            'Recording now',
            'Judged the ongoing recording!'
        )
    }

    @test()
    protected static async opensRecordingWhenItsNameIsClicked() {
        this.renderWith([this.recording({ fileName: 'tilt.xdf' })])

        this.clickPlay('tilt')
        const isOpening = screen.queryByText('Opening…') !== null
        act(() => this.socket?.receive({ contents: btoa('XDF:') }))
        const [file] = this.played

        assert.isEqualDeep(
            {
                sent: JSON.parse(
                    String(FakeWebSocket.callsToSend.at(-1)?.data)
                ),
                isOpening,
                name: file?.name,
                size: file?.size,
                isStillOpening: screen.queryByText('Opening…') !== null,
            },
            {
                sent: {
                    command: 'readRecording',
                    folder: '~/Personomic/Sessions',
                    fileName: 'tilt.xdf',
                },
                isOpening: true,
                name: 'tilt.xdf',
                size: 4,
                isStillOpening: false,
            },
            'Did not open the recording!'
        )
    }

    @test()
    protected static async keepsListWhenRecordingCannotBeOpened() {
        this.renderWith([this.recording({ fileName: 'tilt.xdf' })])

        this.clickPlay('tilt')
        act(() => this.socket?.receive({ error: 'It is gone.' }))

        assert.isEqualDeep(
            {
                error: screen.queryByRole('alert')?.textContent,
                names: this.names,
                numPlayed: this.played.length,
            },
            { error: 'It is gone.', names: ['tilt'], numPlayed: 0 },
            'Did not keep list when recording could not be opened!'
        )
    }

    @test()
    protected static async offersToOpenOnlyRecordingsWithData() {
        this.renderWith([
            this.recording({ fileName: 'a.xdf', isBeingRecorded: true }),
            this.recording({
                fileName: 'b.xdf',
                report: this.report({
                    problems: [{ flag: 'Empty', detail: 'No data recorded.' }],
                }),
            }),
            this.recording({ fileName: 'c.xdf' }),
        ])

        assert.isEqualDeep(
            screen
                .queryAllByRole('button', { name: /^Play / })
                .map((button) => button.textContent),
            ['c'],
            'Did not offer to open only recordings with data!'
        )
    }

    private static clickPlay(name: string) {
        fireEvent.click(screen.getByRole('button', { name: `Play ${name}` }))
        act(() => this.socket?.open())
    }

    @test()
    protected static async saysWhenThereAreNoRecordings() {
        this.renderWith([])

        assert.isTruthy(
            screen.queryByText('No recordings yet.'),
            'Did not say that there are no recordings!'
        )
    }

    @test()
    protected static async showsWhyRecordingsCouldNotBeListed() {
        this.render()
        act(() => this.socket?.receive({ error: 'Not allowed.' }))
        const refused = screen.queryByRole('alert')?.textContent

        this.render()
        act(() => this.socket?.dropConnection())

        assert.isEqualDeep(
            {
                refused,
                isUnreachable: screen
                    .queryAllByRole('alert')
                    .some(({ textContent }) =>
                        textContent?.startsWith('Could not reach')
                    ),
            },
            { refused: 'Not allowed.', isUnreachable: true },
            'Did not show why recordings could not be listed!'
        )
    }

    private static render() {
        render(<FilesView onPlay={(file) => this.played.push(file)} />)
    }

    private static renderWith(recordings: ListedRecording[]) {
        this.render()
        act(() => this.socket?.receive({ recordings }))
    }

    private static recording(
        overrides: Partial<ListedRecording> = {}
    ): ListedRecording {
        return {
            fileName: 'session.xdf',
            folder: '~/Personomic/Sessions',
            sizeBytes: 1000,
            modifiedAtMs: 0,
            report: this.report(),
            ...overrides,
        }
    }

    private static report(
        overrides: Partial<RecordingReport> = {}
    ): RecordingReport {
        return {
            summary: '',
            length: '1:00',
            deviceNames: [],
            problems: [],
            notes: [],
            ...overrides,
        }
    }

    private static get socket() {
        return FakeWebSocket.instances.at(-1)
    }

    private static get rows() {
        return [...document.querySelectorAll('.files__recording')].map((row) =>
            [...row.children].map((cell) => cell.textContent)
        )
    }

    private static get names() {
        return [...document.querySelectorAll('.files__name')].map(
            (name) => name.textContent
        )
    }

    private static get details() {
        return [...document.querySelectorAll('.files__details p')].map(
            (line) => line.textContent
        )
    }
}

function dateText(date: Date) {
    return date.toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}
