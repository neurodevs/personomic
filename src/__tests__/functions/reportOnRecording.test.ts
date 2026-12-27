import { test, assert } from '@neurodevs/node-tdd'

import reportOnRecording from '../../functions/reportOnRecording'
import buildXdfFile, { XdfTestStream } from '../../testDoubles/Xdf/buildXdfFile'
import AbstractPackageTest from '../AbstractPackageTest'

export default class ReportOnRecordingTest extends AbstractPackageTest {
    @test()
    protected static async findsNoProblemsInCompleteRecording() {
        assert.isEqualDeep(
            this.reportOn([this.stream('Muse EEG (abc)'), this.stream('ECG')]),
            {
                summary: '1:05, 2 streams',
                length: '1:05',
                deviceNames: ['ECG', 'Muse EEG (abc)'],
                problems: [],
                notes: [],
            },
            'Found problems in a complete recording!'
        )
    }

    @test()
    protected static async reportsStreamsWithoutData() {
        const { summary, problems } = this.reportOn([
            this.stream('Muse EEG (abc)'),
            this.stream('Muse PPG (abc)', []),
        ])

        assert.isEqualDeep(
            { summary, problems },
            {
                summary: '1:05, 1 stream',
                problems: [
                    { flag: 'No data', detail: 'No data from Muse PPG.' },
                ],
            },
            'Did not report streams without data!'
        )
    }

    @test()
    protected static async reportsExpectedStreamsMissingFromTheFile() {
        const { problems } = this.reportOn(
            [this.stream('Muse EEG (abc)')],
            ['Muse EEG (abc)', 'Zephyr ECG (def)']
        )

        assert.isEqualDeep(
            problems,
            [{ flag: 'No data', detail: 'No data from Zephyr ECG.' }],
            'Did not report expected streams missing from the file!'
        )
    }

    @test()
    protected static async saysWhenNothingWasRecorded() {
        assert.isEqualDeep(
            this.reportOn([this.stream('EEG', []), this.stream('PPG', [])]),
            {
                summary: 'Empty',
                length: '0:00',
                deviceNames: ['EEG', 'PPG'],
                problems: [{ flag: 'Empty', detail: 'No data recorded.' }],
                notes: [],
            },
            'Did not say that nothing was recorded!'
        )
    }

    @test()
    protected static async reportsGapsOfAtLeastOneSecond() {
        const { problems } = this.reportOn([
            this.stream('PPG', this.secondsExcept(20, 60)),
            this.stream('EEG', this.secondsExcept(10, 13)),
            this.stream('ECG', this.secondsExcept(20, 20.5)),
        ])

        assert.isEqualDeep(
            problems,
            [{ flag: 'Gaps', detail: 'Gaps in EEG, PPG (longest 40.0 s).' }],
            'Did not report gaps of at least one second!'
        )
    }

    @test()
    protected static async doesNotReportGapsInStreamsWithoutSteadyRate() {
        const { problems } = this.reportOn([
            this.stream('EEG'),
            { ...this.stream('Temperature', [1, 30]), sampleRateHz: 0 },
        ])

        assert.isEqualDeep(problems, [], 'Reported gaps without steady rate!')
    }

    @test()
    protected static async reportsStreamsThatStopBeforeTheOthers() {
        const { problems } = this.reportOn([
            this.stream('EEG'),
            this.stream('PPG', this.secondsExcept(20, 66)),
            this.stream('ECG', this.secondsExcept(64, 66)),
        ])

        assert.isEqualDeep(
            problems,
            [
                {
                    flag: 'Stopped early',
                    detail: 'PPG stopped early (45.0 s before the end).',
                },
            ],
            'Did not report streams that stop before the others!'
        )
    }

    @test()
    protected static async reportsFileCutShort() {
        const file = this.bytesOf([this.stream('EEG')])
        const cutShort = {
            flag: 'Cut short',
            detail: 'The file was cut short.',
        }

        assert.isEqualDeep(
            [
                reportOnRecording(file.subarray(0, -5)).problems,
                reportOnRecording(
                    this.bytesOf([
                        { ...this.stream('EEG'), footerInfoXml: undefined },
                    ])
                ).problems,
            ],
            [[cutShort], [cutShort]],
            'Did not report a file that was cut short!'
        )
    }

    @test()
    protected static async notesTimestampsThatRunBackwards() {
        const seconds = this.secondsExcept(0, 0)
        seconds.splice(8, 0, seconds[7] - 0.002)
        seconds.splice(4, 0, seconds[3] - 0.0067)

        const { problems, notes } = this.reportOn([this.stream('EEG', seconds)])

        assert.isEqualDeep(
            { problems, notes },
            {
                problems: [],
                notes: [
                    'Timestamps run backwards 2 times in EEG (up to 6.7 ms).',
                ],
            },
            'Did not note timestamps that run backwards!'
        )
    }

    @test()
    protected static async fillsInTimestampsLeftOutOfTheFile() {
        const timestamps = [0, undefined, undefined, 1.5, 2]

        const { summary, problems } = this.reportOn([
            this.stream('EEG', timestamps),
        ])

        assert.isEqualDeep(
            { summary, problems },
            { summary: '0:02, 1 stream', problems: [] },
            'Did not fill in timestamps left out of the file!'
        )
    }

    @test()
    protected static async keepsIdentifiersOfStreamsNamedAlike() {
        const { problems } = this.reportOn([
            this.stream('Muse EEG (abc)'),
            this.stream('Muse EEG (def)', []),
        ])

        assert.isEqualDeep(
            problems,
            [{ flag: 'No data', detail: 'No data from Muse EEG (def).' }],
            'Did not keep identifiers of streams named alike!'
        )
    }

    @test()
    protected static async namesEachDeviceThatSentData() {
        const { deviceNames } = this.reportOn([
            this.streamOf('zephyr-ecg-A0', 'Zephyr ECG (A0)'),
            this.streamOf('zephyr-ecg-B1', 'Zephyr ECG (B1)'),
            this.streamOf('muse-eeg-C2', 'Muse S Gen 1 EEG (C2)'),
            this.streamOf('muse-ppg-C2', 'Muse S Gen 1 PPG (C2)'),
            this.streamOf('govee-humidity', 'Govee Humidity', []),
        ])

        assert.isEqualDeep(
            deviceNames,
            ['Muse S Gen 1', 'Zephyr BioHarness 3', 'Zephyr BioHarness 3'],
            'Did not name each device that sent data!'
        )
    }

    private static streamOf(
        sourceId: string,
        name: string,
        timestamps?: number[]
    ) {
        return { ...this.stream(name, timestamps), sourceId }
    }

    @test()
    protected static async ignoresTextStreams() {
        const { summary, problems } = this.reportOn([
            this.stream('EEG'),
            { ...this.stream('Markers', []), channelFormat: 'string' },
        ])

        assert.isEqualDeep(
            { summary, problems },
            { summary: '1:05, 1 stream', problems: [] },
            'Did not ignore text streams!'
        )
    }

    private static reportOn(streams: XdfTestStream[], expected?: string[]) {
        return reportOnRecording(this.bytesOf(streams), expected)
    }

    private static bytesOf(streams: XdfTestStream[]) {
        return new Uint8Array(buildXdfFile(streams))
    }

    private static stream(
        name: string,
        timestamps: (number | undefined)[] = this.secondsExcept(0, 0)
    ): XdfTestStream {
        return {
            name,
            channelNames: ['A', 'B'],
            sampleRateHz: 2,
            chunks: [{ samples: timestamps.map(() => [1, 2]), timestamps }],
            footerInfoXml: '<sample_count>1</sample_count>',
        }
    }

    private static secondsExcept(after: number, before: number) {
        return Array.from({ length: 131 }, (_, index) => index / 2).filter(
            (second) => second <= after || second >= before
        )
    }
}
