import { test, assert } from '@neurodevs/node-tdd'

import followRecordedStreams, {
    maxMsUntilSaved,
    SteadyStream,
} from '../../functions/followRecordedStreams'
import buildXdfFile, { XdfTestStream } from '../../testDoubles/Xdf/buildXdfFile'
import AbstractPackageTest from '../AbstractPackageTest'

export default class FollowRecordedStreamsTest extends AbstractPackageTest {
    private static readonly eeg: XdfTestStream = {
        name: 'Muse 2 EEG (abc)',
        channelNames: ['TP9'],
        chunks: [{ samples: [[1], [2]], timestamps: [1, 2] }],
    }
    private static readonly headerOnly: XdfTestStream = {
        name: 'Muse 2 PPG (abc)',
        channelNames: ['INFRARED'],
    }

    @test()
    protected static async tellsWhichStreamsHaveSamplesInTheFile() {
        const followed = followRecordedStreams()
        followed.read(this.bytesOf([this.eeg, this.headerOnly]), 0)

        assert.isEqualDeep(
            [this.eeg, this.headerOnly, { name: 'Never seen' }].map(
                ({ name }) => followed.isBeingRecorded(this.steady(name!), 0)
            ),
            [true, false, false],
            'Did not tell which streams have samples in the file!'
        )
    }

    @test()
    protected static async readsAFileThatArrivesInPieces() {
        const followed = followRecordedStreams()

        for (const byte of this.bytesOf([this.headerOnly, this.eeg])) {
            followed.read(new Uint8Array([byte]), 0)
        }

        assert.isTrue(
            followed.isBeingRecorded(this.steady(this.eeg.name!), 0),
            'Did not read a file that arrives in pieces!'
        )
    }

    @test('four-channel EEG', 256, 4, 5762)
    @test('one-channel ECG', 250, 1, 6820)
    @test('respiration', 1000 / 56, 1, 30_486)
    protected static async allows5SecondsPlusTheTimeToFillTheFileBuffer(
        sampleRateHz: number,
        numChannels: number,
        expectedMs: number
    ) {
        assert.isEqual(
            Math.round(
                maxMsUntilSaved({
                    name: '',
                    sampleRateHz,
                    channelNames: Array(numChannels).fill(''),
                })
            ),
            expectedMs,
            'Did not allow 5 seconds plus the time to fill the file buffer!'
        )
    }

    @test('just within its limit', 0, true)
    @test('after its limit', 1, false)
    protected static async forgetsAStreamThatIsNoLongerWritten(
        msPastLimit: number,
        expected: boolean
    ) {
        const stream = this.steady(this.eeg.name!)
        const nowMs = maxMsUntilSaved(stream) + msPastLimit
        const followed = followRecordedStreams()
        followed.read(this.bytesOf([this.eeg]), 0)

        assert.isEqual(
            followed.isBeingRecorded(stream, nowMs),
            expected,
            'Did not judge a stream by when it was last written!'
        )
    }

    @test()
    protected static async matchesNamesThatAreEscapedInTheFile() {
        const followed = followRecordedStreams()
        followed.read(
            this.bytesOf([{ ...this.eeg, name: 'A &amp; B &lt;1&gt;' }]),
            0
        )

        assert.isTrue(
            followed.isBeingRecorded(this.steady('A & B <1>'), 0),
            'Did not match a name that is escaped in the file!'
        )
    }

    private static steady(name: string): SteadyStream {
        return { name, sampleRateHz: 256, channelNames: ['TP9'] }
    }

    private static bytesOf(streams: XdfTestStream[]) {
        return new Uint8Array(buildXdfFile(streams, '<version>1.0</version>'))
    }
}
