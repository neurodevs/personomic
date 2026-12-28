import { test, assert } from '@neurodevs/node-tdd'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { RecordingReport } from '../../../functions/reportOnRecording'
import FakeWebSocket from '../../../testDoubles/WebSocket/FakeWebSocket'
import { setDownloadFile } from '../../../functions/downloadFile'
import { setNow } from '../../../ui/components/RecordPathFields'
import { setWebSocketComponent } from '../../../ui/components/StreamMonitor'
import FilesView, { ListedRecording } from '../../../ui/views/FilesView'
import AbstractPackageTest from '../../AbstractPackageTest'
import contentsOfZip from '../../../testDoubles/Zip/contentsOfZip'

export default class FilesViewTest extends AbstractPackageTest {
    private static played: File[] = []
    private static downloads: File[] = []

    protected static async beforeEach() {
        await super.beforeEach()

        setWebSocketComponent(FakeWebSocket as any)
        FakeWebSocket.resetTestDouble()
        this.played = []
        this.downloads = []
        setDownloadFile((file) => this.downloads.push(file))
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
                    '',
                    'tilt',
                    dateText(new Date(2026, 9, 30, 0, 35, 33)),
                    '3:38',
                    '909 KB',
                    '3 devices',
                    'Sessions',
                    'No problems',
                ],
            ],
            'Did not show the recording!'
        )
    }

    @test()
    protected static async graysOutOnlyDefaultNames() {
        const empty = this.report({
            problems: [{ flag: 'Empty', detail: 'No data recorded.' }],
        })
        this.renderWith([
            this.recording({ fileName: 'session_2026-10-04_10-00-00.xdf' }),
            this.recording({
                fileName: 'session_2026-10-03_10-00-00.xdf',
                report: empty,
            }),
            this.recording({ fileName: 'tilt_2026-10-02_10-00-00.xdf' }),
            this.recording({ fileName: 'session-2_2026-10-01_10-00-00.xdf' }),
        ])

        assert.isEqualDeep(
            [...document.querySelectorAll('.files__name')].map((name) => [
                name.textContent,
                name.classList.contains('files__name--default'),
            ]),
            [
                ['session', true],
                ['session', true],
                ['tilt', false],
                ['session-2', false],
            ],
            'Did not gray out only default names!'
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
    protected static async sortsByEachColumnBothWays() {
        const problem = { flag: 'Gaps', detail: 'Gaps in ECG.' }
        this.renderWith([
            this.recording({
                fileName: 'b_2026-10-07_10-00-00.xdf',
                folder: '/2',
                sizeBytes: 3000,
                report: this.report({
                    length: '10:00',
                    deviceNames: ['Muse 2', 'Muse 2'],
                }),
            }),
            this.recording({
                fileName: 'C_2026-10-08_10-00-00.xdf',
                folder: '/1',
                sizeBytes: 1000,
                report: this.report({ length: '9:59', problems: [problem] }),
            }),
            this.recording({
                fileName: 'a_2026-10-09_10-00-00.xdf',
                folder: '/3',
                sizeBytes: 2000,
                report: this.report({
                    length: '0:05',
                    deviceNames: ['Muse 2'],
                    problems: [problem, { ...problem, flag: 'No data' }],
                }),
            }),
        ])

        const orders = [
            'Name',
            'Recorded',
            'Length',
            'Size',
            'Devices',
            'Folder',
            'Problems',
        ].map((column) => {
            this.click(column)
            const first = this.names.join('')
            this.click(column)
            return [column, first, this.names.join('')]
        })

        assert.isEqualDeep(
            orders,
            [
                ['Name', 'abC', 'Cba'],
                ['Recorded', 'aCb', 'bCa'],
                ['Length', 'bCa', 'aCb'],
                ['Size', 'baC', 'Cab'],
                ['Devices', 'baC', 'Cab'],
                ['Folder', 'Cba', 'abC'],
                ['Problems', 'aCb', 'bCa'],
            ],
            'Did not sort by each column both ways!'
        )
    }

    @test()
    protected static async tellsWhichColumnIsSortedAndHow() {
        this.renderWith(this.threeRecordings)
        const atFirst = this.sortedColumns
        this.click('Recorded')
        const reversed = this.sortedColumns
        this.click('Size')

        assert.isEqualDeep(
            [atFirst, reversed, this.sortedColumns],
            [
                [['Recorded', 'descending']],
                [['Recorded', 'ascending']],
                [['Size', 'descending']],
            ],
            'Did not tell which column is sorted and how!'
        )
    }

    @test()
    protected static async showsNewestFirstAmongEqualRecordings() {
        this.renderWith([
            this.recording({ fileName: 'old_2026-10-07_10-00-00.xdf' }),
            this.recording({ fileName: 'new_2026-10-09_10-00-00.xdf' }),
        ])
        this.click('Size')
        const descending = this.names
        this.click('Size')

        assert.isEqualDeep(
            [descending, this.names],
            [
                ['new', 'old'],
                ['new', 'old'],
            ],
            'Did not show newest first among equal recordings!'
        )
    }

    private static get sortedColumns() {
        return [...document.querySelectorAll('th[aria-sort]')].map((header) => [
            header.textContent,
            header.getAttribute('aria-sort'),
        ])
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
    protected static async showsFullPathOfFoldersOutsidePersonomic() {
        this.renderWith([this.recording({ folder: '/Volumes/lab' })])

        assert.isEqual(
            this.rows[0]?.at(-2),
            '/Volumes/lab',
            'Did not show full path of folder outside Personomic!'
        )
    }

    @test()
    protected static async shortensWindowsFoldersInsidePersonomic() {
        this.renderWith([this.recording({ folder: '~\\Personomic\\Sessions' })])

        assert.isEqual(
            this.rows[0]?.at(-2),
            'Sessions',
            'Did not shorten Windows folder inside Personomic!'
        )
    }

    @test()
    protected static async opensFolderWhenItIsClicked() {
        this.renderWith([this.recording()])

        this.click('Open folder ~/Personomic/Sessions')
        act(() => this.socket?.open())
        const sent = this.lastSent
        act(() => this.socket?.receive({}))

        assert.isEqualDeep(
            {
                sent,
                names: this.names,
                hasError: screen.queryByRole('alert') !== null,
            },
            {
                sent: {
                    command: 'openRecordingFolder',
                    folder: '~/Personomic/Sessions',
                },
                names: ['session'],
                hasError: false,
            },
            'Did not open folder when it was clicked!'
        )
    }

    @test()
    protected static async showsWhyFolderCouldNotBeOpenedUntilTriedAgain() {
        this.renderWith([this.recording()])
        const getError = () => screen.queryByRole('alert')?.textContent

        this.click('Open folder ~/Personomic/Sessions')
        act(() => this.socket?.receive({ error: 'It is gone.' }))
        const refused = getError()
        this.click('Open folder ~/Personomic/Sessions')
        const triedAgain = getError()
        act(() => this.socket?.dropConnection())

        assert.isEqualDeep(
            {
                refused,
                triedAgain,
                isUnreachable: getError()?.startsWith('Could not reach'),
                names: this.names,
            },
            {
                refused: 'It is gone.',
                triedAgain: undefined,
                isUnreachable: true,
                names: ['session'],
            },
            'Did not show why folder could not be opened!'
        )
    }

    @test()
    protected static async archivesSelectedRecordingsAtOnce() {
        this.renderWith(this.threeRecordings)
        const before = this.actions

        this.select('a.xdf', 'c.xdf')
        const { actions } = this
        this.click('Archive')
        act(() => this.socket?.open())

        assert.isEqualDeep(
            { before, actions, sent: this.lastSent },
            {
                before: [],
                actions: ['2 selected', 'Download', 'Archive', 'Delete'],
                sent: {
                    command: 'archiveRecordings',
                    recordings: [
                        { folder: '~/Personomic/Sessions', fileName: 'a.xdf' },
                        { folder: '~/Personomic/Sessions', fileName: 'c.xdf' },
                    ],
                },
            },
            'Did not archive selected recordings at once!'
        )
    }

    @test()
    protected static async downloadsOneSelectedRecordingAsItIs() {
        this.renderWith(this.threeRecordings)
        this.select('b.xdf')

        this.click('Download')
        await this.replyToDownload({ contents: btoa('XDF:b') })

        assert.isEqualDeep(
            this.downloads.map(({ name, size }) => [name, size]),
            [['b.xdf', 5]],
            'Did not download one selected recording as it is!'
        )
    }

    @test()
    protected static async downloadsSeveralSelectedRecordingsAsOneZip() {
        setNow(() => new Date(2026, 11, 27, 16, 45, 10))
        this.renderWith(this.threeRecordings)
        this.select('a.xdf', 'c.xdf')

        this.click('Download')
        const first = await this.replyToDownload({ contents: btoa('a') })
        const progress = this.actions[0]
        const numDownloadsBefore = this.downloads.length
        const second = await this.replyToDownload({ contents: btoa('cc') })
        const [zip] = this.downloads

        assert.isEqualDeep(
            {
                asked: [first, second],
                progress,
                numDownloads: [numDownloadsBefore, this.downloads.length],
                name: zip?.name,
                contents: zip && (await contentsOfZip(zip)),
                afterwards: this.actions[0],
            },
            {
                asked: ['a.xdf', 'c.xdf'],
                progress: 'Downloading 2 of 2…',
                numDownloads: [0, 1],
                name: 'recordings_2026-12-27_16-45-10.zip',
                contents: { 'a.xdf': [97], 'c.xdf': [99, 99] },
                afterwards: '2 selected',
            },
            'Did not download several selected recordings as one zip!'
        )
    }

    @test()
    protected static async zipsTheRestWhenOneFails() {
        this.renderWith(this.threeRecordings)
        this.select('a.xdf', 'c.xdf')

        this.click('Download')
        await this.replyToDownload({ error: 'It is gone.' })
        await this.replyToDownload({ contents: btoa('c') })
        const [zip] = this.downloads

        assert.isEqualDeep(
            {
                contents: zip && (await contentsOfZip(zip)),
                error: screen.queryByRole('alert')?.textContent,
            },
            {
                contents: { 'c.xdf': [99] },
                error: '1 of 2 could not be downloaded. It is gone.',
            },
            'Did not zip the rest when one failed!'
        )
    }

    @test()
    protected static async downloadsNoZipWhenAllFail() {
        this.renderWith(this.threeRecordings)
        this.select('a.xdf', 'c.xdf')

        this.click('Download')
        await this.replyToDownload({ error: 'It is gone.' })
        await this.replyToDownload({ error: 'It is gone.' })

        assert.isEqualDeep(
            {
                numDownloads: this.downloads.length,
                error: screen.queryByRole('alert')?.textContent,
            },
            {
                numDownloads: 0,
                error: '2 of 2 could not be downloaded. It is gone.',
            },
            'Downloaded a zip although all failed!'
        )
    }

    private static async replyToDownload(reply: object) {
        act(() => this.socket?.open())
        const { fileName } = this.lastSent
        await act(async () => this.socket?.receive(reply))
        return fileName
    }

    @test()
    protected static async deletesSelectedRecordingsOnlyOnceConfirmed() {
        this.renderWith(this.threeRecordings)
        this.select('b.xdf')
        const numSent = FakeWebSocket.instances.length

        this.click('Delete')
        const numSentUnconfirmed = FakeWebSocket.instances.length - numSent
        const { actions } = this
        this.click('Cancel')
        const afterCancel = this.actions
        this.click('Delete')
        this.click('Delete')
        act(() => this.socket?.open())

        assert.isEqualDeep(
            { numSentUnconfirmed, actions, afterCancel, sent: this.lastSent },
            {
                numSentUnconfirmed: 0,
                actions: ['Move 1 recording to the Trash?', 'Delete', 'Cancel'],
                afterCancel: ['1 selected', 'Download', 'Archive', 'Delete'],
                sent: {
                    command: 'deleteRecordings',
                    recordings: [
                        { folder: '~/Personomic/Sessions', fileName: 'b.xdf' },
                    ],
                },
            },
            'Did not delete only once confirmed!'
        )
    }

    @test()
    protected static async listsAgainAndClearsSelectionAfterArchiving() {
        this.renderWith(this.threeRecordings)
        this.select('a.xdf')
        this.click('Archive')
        act(() => this.socket?.receive({ error: 'One is gone.' }))
        act(() => this.socket?.open())
        const { command } = this.lastSent
        act(() =>
            this.socket?.receive({
                recordings: this.threeRecordings.slice(1),
            })
        )

        assert.isEqualDeep(
            {
                command,
                names: this.names,
                actions: this.actions,
                error: screen.queryByRole('alert')?.textContent,
            },
            {
                command: 'listRecordings',
                names: ['b', 'c'],
                actions: [],
                error: 'One is gone.',
            },
            'Did not list again and clear selection after archiving!'
        )
    }

    @test()
    protected static async showsArchivedRecordingsInstead() {
        localStorage.setItem('personomic.recordDirectory', '/data')
        this.renderWith(this.threeRecordings)
        this.select('a.xdf')

        this.toggleArchived()
        const whileChecking = {
            names: this.names,
            status: screen.queryByRole('status')?.textContent,
        }
        act(() => this.socket?.open())
        const asked = this.lastSent
        act(() =>
            this.socket?.receive({
                recordings: [this.recording({ fileName: 'old.xdf' })],
            })
        )

        assert.isEqualDeep(
            {
                whileChecking,
                asked,
                names: this.names,
                actions: this.actions,
                heading: screen.getByRole('heading').textContent,
            },
            {
                whileChecking: { names: [], status: 'Checking recordings…' },
                asked: {
                    command: 'listArchivedRecordings',
                    directory: '/data',
                },
                names: ['old'],
                actions: [],
                heading: 'Archived recordings',
            },
            'Did not show archived recordings instead!'
        )
    }

    @test()
    protected static async returnsFromAnEmptyArchive() {
        this.renderWith(this.threeRecordings)
        this.toggleArchived()
        act(() => this.socket?.receive({ recordings: [] }))
        const isSaidToBeEmpty =
            screen.queryByText('No archived recordings.') !== null

        this.toggleArchived()
        act(() => this.socket?.open())

        assert.isEqualDeep(
            { isSaidToBeEmpty, command: this.lastSent.command },
            { isSaidToBeEmpty: true, command: 'listRecordings' },
            'Did not return from an empty archive!'
        )
    }

    @test()
    protected static async restoresArchivedRecordingsInsteadOfArchiving() {
        this.renderWith([])
        this.toggleArchived()
        act(() => this.socket?.receive({ recordings: this.threeRecordings }))
        this.select('a.xdf', 'c.xdf')
        const actions = this.actions

        this.click('Restore')
        act(() => this.socket?.open())
        const restore = this.lastSent
        act(() => this.socket?.receive({}))
        act(() => this.socket?.open())

        assert.isEqualDeep(
            { actions, restore, next: this.lastSent.command },
            {
                actions: ['2 selected', 'Download', 'Restore', 'Delete'],
                restore: {
                    command: 'restoreRecordings',
                    recordings: ['a.xdf', 'c.xdf'].map((fileName) => ({
                        folder: '~/Personomic/Sessions',
                        fileName,
                    })),
                },
                next: 'listArchivedRecordings',
            },
            'Did not restore archived recordings instead of archiving!'
        )
    }

    @test()
    protected static async listsArchiveAgainAfterDeletingFromIt() {
        this.renderWith([])
        this.toggleArchived()
        act(() => this.socket?.receive({ recordings: this.threeRecordings }))
        this.select('a.xdf')
        this.click('Delete')
        this.click('Delete')
        act(() => this.socket?.receive({}))
        act(() => this.socket?.open())

        assert.isEqual(
            this.lastSent.command,
            'listArchivedRecordings',
            'Did not list the archive again after deleting from it!'
        )
    }

    @test()
    protected static async ignoresListThatArrivesAfterSwitching() {
        this.render()
        const first = this.socket
        this.toggleArchived()
        act(() => first?.receive({ recordings: this.threeRecordings }))

        assert.isEqualDeep(
            this.names,
            [],
            'Showed a list that arrived after switching!'
        )
    }

    private static toggleArchived() {
        fireEvent.click(screen.getByRole('checkbox', { name: 'Show archived' }))
    }

    @test()
    protected static async selectsAllShownRecordings() {
        const [a, b, c] = this.threeRecordings
        this.renderWith([
            a,
            {
                ...b,
                report: this.report({
                    problems: [{ flag: 'Empty', detail: 'No data recorded.' }],
                }),
            },
            { ...c, isBeingRecorded: true },
            this.recording({ fileName: 'd.xdf' }),
        ])

        this.select('all')
        const all = this.actions[0]
        fireEvent.click(screen.getByRole('checkbox', { name: 'Hide empty' }))
        const shownOnly = this.actions[0]
        this.select('all')

        assert.isEqualDeep(
            { all, shownOnly, none: this.actions },
            { all: '3 selected', shownOnly: '2 selected', none: [] },
            'Did not select all shown recordings!'
        )
    }

    @test()
    protected static async selectsOnlyEmptyRecordings() {
        this.renderWith(this.twoEmptyAmongFour)
        this.select('a.xdf')

        this.toggleSelectEmpty()

        assert.isEqualDeep(
            this.selectedNames,
            ['Select b.xdf', 'Select d.xdf'],
            'Did not select only the empty recordings!'
        )
    }

    @test()
    protected static async showsHiddenEmptyRecordingsWhenSelectingThem() {
        this.renderWith(this.twoEmptyAmongFour)
        fireEvent.click(screen.getByRole('checkbox', { name: 'Hide empty' }))

        this.toggleSelectEmpty()

        assert.isEqualDeep(
            { names: this.names, selected: this.selectedNames },
            {
                names: ['a', 'b', 'c', 'd'],
                selected: ['Select b.xdf', 'Select d.xdf'],
            },
            'Did not show hidden empty recordings when selecting them!'
        )
    }

    @test()
    protected static async offersToSelectEmptyOnlyWhenThereAreSome() {
        const [a, b] = this.twoEmptyAmongFour
        this.renderWith([a, { ...b, isBeingRecorded: true }])

        assert.isNull(
            screen.queryByRole('checkbox', { name: 'Select empty' }),
            'Offered to select empty recordings without any!'
        )
    }

    @test()
    protected static async offersToHideEmptyOnlyWhileThereAreSome() {
        const [a, b, c, d] = this.twoEmptyAmongFour
        this.renderWith([a, b, c, d])
        const withEmpty = this.isHideEmptyOffered

        this.toggleSelectEmpty()
        this.click('Archive')
        act(() => this.socket?.open())
        act(() => this.socket?.receive({}))
        act(() => this.socket?.receive({ recordings: [a, c] }))

        assert.isEqualDeep(
            {
                withEmpty,
                withoutEmpty: this.isHideEmptyOffered,
                names: this.names,
            },
            { withEmpty: true, withoutEmpty: false, names: ['a', 'c'] },
            'Did not offer to hide empty recordings only while there are some!'
        )
    }

    private static get isHideEmptyOffered() {
        return screen.queryByRole('checkbox', { name: 'Hide empty' }) !== null
    }

    @test()
    protected static async deselectsOnlyEmptyRecordingsWhenUnchecked() {
        this.renderWith(this.twoEmptyAmongFour)
        const before = this.selectEmpty.checked

        this.select('all')
        const withAll = this.selectEmpty.checked
        this.toggleSelectEmpty()

        assert.isEqualDeep(
            {
                before,
                withAll,
                after: this.selectEmpty.checked,
                selected: this.selectedNames,
            },
            {
                before: false,
                withAll: true,
                after: false,
                selected: ['Select a.xdf', 'Select c.xdf'],
            },
            'Did not deselect only the empty recordings!'
        )
    }

    private static toggleSelectEmpty() {
        fireEvent.click(this.selectEmpty)
    }

    private static get selectEmpty() {
        return screen.getByRole<HTMLInputElement>('checkbox', {
            name: 'Select empty',
        })
    }

    private static get twoEmptyAmongFour() {
        const report = this.report({
            problems: [{ flag: 'Empty', detail: 'No data recorded.' }],
        })

        return [
            this.recording({ fileName: 'a.xdf' }),
            this.recording({ fileName: 'b.xdf', report }),
            this.recording({ fileName: 'c.xdf' }),
            this.recording({ fileName: 'd.xdf', report }),
        ]
    }

    private static get selectedNames() {
        return screen
            .getAllByRole<HTMLInputElement>('checkbox', { name: /xdf/ })
            .filter(({ checked }) => checked)
            .map((checkbox) => checkbox.getAttribute('aria-label'))
    }

    private static get threeRecordings() {
        return ['a.xdf', 'b.xdf', 'c.xdf'].map((fileName) =>
            this.recording({ fileName })
        )
    }

    private static select(...fileNames: string[]) {
        for (const fileName of fileNames) {
            fireEvent.click(
                screen.getByRole('checkbox', { name: `Select ${fileName}` })
            )
        }
    }

    private static click(name: string) {
        fireEvent.click(screen.getByRole('button', { name }))
    }

    private static get actions() {
        return [...document.querySelectorAll('.files__actions > *')].map(
            (action) => action.textContent
        )
    }

    private static get lastSent() {
        return JSON.parse(String(FakeWebSocket.callsToSend.at(-1)?.data))
    }

    @test()
    protected static async opensRecordingWhenItsNameIsClicked() {
        this.renderWith([this.recording({ fileName: 'tilt.xdf' })])

        this.clickPlay('tilt')
        const isOpening = screen.queryByText('Opening…') !== null
        await act(async () => this.socket?.receive({ contents: btoa('XDF:') }))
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
        await act(async () => this.socket?.receive({ error: 'It is gone.' }))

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

        assert.isEqual(
            document.querySelectorAll('.playback-icon').length,
            1,
            'Did not mark only recordings with data as playable!'
        )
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
