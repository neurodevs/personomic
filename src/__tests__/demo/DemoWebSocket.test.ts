import { test, assert } from '@neurodevs/node-tdd'

import DemoWebSocket from '../../demo/DemoWebSocket'
import simulatedDeviceOf from '../../demo/simulatedDevices'
import AbstractPackageTest from '../AbstractPackageTest'

export default class DemoWebSocketTest extends AbstractPackageTest {
    private static nowMs: number
    private static sockets: DemoWebSocket[]

    protected static async beforeEach() {
        await super.beforeEach()

        DemoWebSocket.reset()
        DemoWebSocket.latencyMs = 0
        DemoWebSocket.pushIntervalMs = 1
        this.nowMs = 0
        DemoWebSocket.clock = () => this.nowMs
        this.sockets = []
    }

    protected static async afterEach() {
        this.sockets.forEach((socket) => socket.close())
        await super.afterEach()
    }

    @test()
    protected static async opensSoonAfterBeingCreated() {
        const socket = this.socketOn(8763)

        await new Promise<void>((resolve) => (socket.onopen = resolve))

        assert.isEqual(
            socket.readyState,
            WebSocket.OPEN,
            'Did not open soon after being created!'
        )
    }

    @test()
    protected static async listsADemoProtocol() {
        const { protocols } = await this.command({ command: 'listProtocols' })

        assert.isEqualDeep(
            protocols,
            [
                {
                    fileName: 'muse-meditation.json',
                    protocol: {
                        schemaVersion: 1,
                        name: 'Muse meditation',
                        devices: [{ deviceName: 'Muse S Gen 2' }],
                    },
                },
            ],
            'Did not list a demo protocol!'
        )
    }

    @test()
    protected static async reportsNoRunningSessionAtFirst() {
        const reply = await this.command({ command: 'status' })

        assert.isEqualDeep(reply, {}, 'Reported a running session at first!')
    }

    @test()
    protected static async scansANearbyMuse() {
        const { scanned } = await this.command({
            command: 'scan',
            deviceNames: ['Muse S Gen 2'],
        })

        assert.isEqualDeep(
            scanned,
            { 'Muse S Gen 2': [this.scannedMuse] },
            'Did not scan a nearby Muse!'
        )
    }

    @test()
    protected static async scansANearbyDeviceOfAnyOtherBiosensor() {
        const { scanned } = await this.command({
            command: 'scan',
            deviceNames: ['OpenBCI Cyton', 'Zephyr BioHarness 3'],
        })

        assert.isEqualDeep(
            Object.keys(scanned),
            ['OpenBCI Cyton', 'Zephyr BioHarness 3'],
            'Did not scan a nearby device of other biosensors!'
        )
    }

    @test()
    protected static async scansNothingForAnUnknownDevice() {
        const { scanned } = await this.command({
            command: 'scan',
            deviceNames: ['Toaster 3000'],
        })

        assert.isEqualDeep(
            scanned,
            {},
            'Scanned something for a device it does not know!'
        )
    }

    @test()
    protected static async startsWithTheRequestedMuseAndRecordPath() {
        const reply = await this.startMuse()

        assert.isEqualDeep(
            reply,
            {
                devices: [this.museRequest],
                xdfRecordPath: this.recordPath,
            },
            'Did not start with the requested Muse and record path!'
        )
    }

    @test()
    protected static async startsAutoDetectedMuseAsMuseSGen2() {
        const { devices } = await this.command({
            command: 'start',
            devices: [{ deviceName: 'Muse' }],
        })

        assert.isEqualDeep(
            devices,
            [{ deviceName: 'Muse S Gen 2' }],
            'Did not start an auto-detected Muse as a Muse S Gen 2!'
        )
    }

    @test()
    protected static async startsAnyBiosensor() {
        const { devices, error } = await this.command({
            command: 'start',
            devices: [{ deviceName: 'OpenBCI Cyton' }],
        })

        assert.isEqualDeep(
            [devices, error],
            [[{ deviceName: 'OpenBCI Cyton' }], undefined],
            'Did not start a biosensor other than a Muse!'
        )
    }

    @test()
    protected static async refusesToStartAnUnknownDevice() {
        const { error } = await this.command({
            command: 'start',
            devices: [{ deviceName: 'Toaster 3000' }],
        })

        assert.isEqual(
            error,
            'The demo does not simulate Toaster 3000.',
            'Did not refuse to start a device it does not know!'
        )
    }

    @test()
    protected static async reportsTheStreamsOfEachStartedDevice() {
        const statusSocket = this.socketOn(8764)
        await this.nextMessageOn(statusSocket)

        const status = this.nextMessageOn(statusSocket)
        await this.command({
            command: 'start',
            devices: [
                { deviceName: 'Zephyr BioHarness 3' },
                { deviceName: 'OpenBCI Cyton', exgType: 'ECG' },
            ],
        })

        assert.isEqualDeep(
            this.streamSummaryOf(await status).map(
                ({ deviceName, streams }: any) => [
                    deviceName,
                    streams.map(([type, port]: any) => [type, port]),
                ]
            ),
            [
                [
                    'Zephyr BioHarness 3',
                    [
                        ['ECG', 8765],
                        ['RESP', 8766],
                        ['ACCEL', 8767],
                        ['RR', 8768],
                    ],
                ],
                [
                    'OpenBCI Cyton',
                    [
                        ['ECG', 8769],
                        ['ACCEL', 8770],
                    ],
                ],
            ],
            'Did not report the streams of each started device!'
        )
    }

    @test()
    protected static async reportsOnlyTheStreamsLeftEnabled() {
        const statusSocket = this.socketOn(8764)
        await this.nextMessageOn(statusSocket)

        const status = this.nextMessageOn(statusSocket)
        await this.command({
            command: 'start',
            devices: [{ ...this.museRequest, disableStreams: ['EEG'] }],
        })

        assert.isEqualDeep(
            this.streamSummaryOf(await status)[0].streams,
            [
                ['PPG', 8765, 64, 3],
                ['ACCEL', 8766, 52, 3],
                ['GYRO', 8767, 52, 3],
            ],
            'Did not report only the streams left enabled!'
        )
    }

    @test()
    protected static async streamsAnEnabledStreamOnThePortItIsReportedOn() {
        await this.command({
            command: 'start',
            devices: [{ ...this.museRequest, disableStreams: ['EEG'] }],
        })
        const ppgSocket = await this.openEegSocket()

        const data = this.nextMessageOn(ppgSocket)
        this.nowMs = 1000

        const { samples } = await data

        assert.isEqual(
            samples.length,
            64 * 3,
            'Did not stream PPG on the first port once EEG was disabled!'
        )
    }

    @test()
    protected static async streamsSamplesOfANonMuseDevice() {
        await this.command({
            command: 'start',
            devices: [{ deviceName: 'Zephyr BioHarness 3' }],
        })
        const ecgSocket = await this.openEegSocket()

        const data = this.nextMessageOn(ecgSocket)
        this.nowMs = 1000

        const { samples } = await data

        assert.isEqual(
            samples.length,
            250,
            'Did not stream samples of a Zephyr ECG!'
        )
    }

    @test()
    protected static async streamsSkippedMinutesInChunksOfAtMostTenSeconds() {
        const chunks = await this.chunksAfterSkipping(2 * 60_000)

        assert.isEqualDeep(
            chunks.map(({ samples }) => samples.length),
            Array(12).fill(10 * 250),
            'Did not stream skipped minutes in chunks of at most ten seconds!'
        )
    }

    @test()
    protected static async keepsTimestampsContinuousAcrossChunks() {
        const chunks = await this.chunksAfterSkipping(2 * 60_000)
        const timestamps = chunks.flatMap((chunk) => chunk.timestamps)

        assert.isEqualDeep(
            timestamps,
            Array.from({ length: 2 * 60 * 250 }, (_, i) => i / 250),
            'Did not keep timestamps continuous across chunks!'
        )
    }

    @test()
    protected static async offersNoMinutesToSkipWithoutASession() {
        assert.isEqual(
            DemoWebSocket.maxMinutesToSkip(),
            0,
            'Offered minutes to skip without a session!'
        )
    }

    @test()
    protected static async offersAsManyMinutesAsTheTabCanHold() {
        DemoWebSocket.maxValuesHeld = this.zephyrValuesPerMinute * 10.5
        await this.startZephyr()

        assert.isEqual(
            DemoWebSocket.maxMinutesToSkip(),
            10,
            'Did not offer as many minutes as the tab can hold!'
        )
    }

    @test()
    protected static async countsMinutesAlreadyStreamedAgainstWhatItCanHold() {
        DemoWebSocket.maxValuesHeld = this.zephyrValuesPerMinute * 10.5
        await this.startZephyr()

        DemoWebSocket.skipAhead(3 * 60_000)
        this.nowMs = 60_000

        assert.isEqual(
            DemoWebSocket.maxMinutesToSkip(),
            6,
            'Did not count minutes already streamed against what it can hold!'
        )
    }

    @test()
    protected static async forgetsSkippedTimeOnReset() {
        DemoWebSocket.skipAhead(60_000)
        DemoWebSocket.reset()

        await this.command({
            command: 'start',
            devices: [{ deviceName: 'Zephyr BioHarness 3' }],
        })
        const ecgSocket = await this.openEegSocket()

        const data = this.nextMessageOn(ecgSocket)
        this.nowMs = 1000

        const { samples } = await data

        assert.isEqual(
            samples.length,
            250,
            'Did not forget skipped time on reset!'
        )
    }

    @test()
    protected static async reportsTheRunningSessionAfterStart() {
        await this.startMuse()

        const reply = await this.command({ command: 'status' })

        assert.isEqualDeep(
            reply,
            { devices: [this.museRequest], xdfRecordPath: this.recordPath },
            'Did not report the running session after start!'
        )
    }

    @test()
    protected static async reportsNoDevicesBeforeStart() {
        const status = await this.nextMessageOn(this.socketOn(8764))

        assert.isEqualDeep(
            status,
            { devices: [] },
            'Reported devices before start!'
        )
    }

    @test()
    protected static async reportsStreamingMuseAfterStart() {
        const statusSocket = this.socketOn(8764)
        await this.nextMessageOn(statusSocket)

        const status = this.nextMessageOn(statusSocket)
        await this.startMuse()

        assert.isEqualDeep(
            this.streamSummaryOf(await status),
            [
                {
                    deviceName: 'Muse S Gen 2',
                    state: 'streaming',
                    streams: [
                        ['EEG', 8765, 256, 5],
                        ['PPG', 8766, 64, 3],
                        ['ACCEL', 8767, 52, 3],
                        ['GYRO', 8768, 52, 3],
                    ],
                },
            ],
            'Did not report a streaming Muse after start!'
        )
    }

    @test()
    protected static async reportsNoDevicesAfterStop() {
        await this.startMuse()
        const statusSocket = this.socketOn(8764)
        await this.nextMessageOn(statusSocket)

        const status = this.nextMessageOn(statusSocket)
        await this.command({ command: 'stop' })

        assert.isEqualDeep(
            await status,
            { devices: [] },
            'Reported devices after stop!'
        )
    }

    @test()
    protected static async forgetsTheRunningSessionWhenReset() {
        await this.startMuse()

        DemoWebSocket.reset()

        assert.isEqualDeep(
            await this.command({ command: 'status' }),
            {},
            'Did not forget the running session when reset!'
        )
    }

    @test()
    protected static async streamsEverySampleDueSinceOpening() {
        await this.startMuse()
        const eegSocket = this.socketOn(8765)
        await new Promise<void>((resolve) => (eegSocket.onopen = resolve))

        const data = this.nextMessageOn(eegSocket)
        this.nowMs = 1000

        const { samples, timestamps } = await data

        assert.isEqualDeep(
            [samples.length, timestamps.length],
            [256 * 5, 256],
            'Did not stream every sample due since opening!'
        )
    }

    @test()
    protected static async reportsReconnectingThenStreamingWhenSignalIsLost() {
        DemoWebSocket.reconnectAfterMs = 0
        await this.startMuse()
        const statusSocket = this.socketOn(8764)
        await this.nextMessageOn(statusSocket)

        const states: string[] = []
        const twoStates = new Promise<void>((resolve) => {
            statusSocket.onmessage = (event) => {
                states.push(JSON.parse(event.data).devices[0].state)
                if (states.length === 2) {
                    resolve()
                }
            }
        })

        DemoWebSocket.loseSignal()
        await twoStates

        assert.isEqualDeep(
            states,
            ['reconnecting', 'streaming'],
            'Did not report reconnecting, then streaming, when signal was lost!'
        )
    }

    @test()
    protected static async streamsNothingWhileSignalIsLost() {
        DemoWebSocket.reconnectAfterMs = 60_000
        await this.startMuse()
        const eegSocket = await this.openEegSocket()

        let numMessages = 0
        eegSocket.onmessage = () => numMessages++

        DemoWebSocket.loseSignal()
        this.nowMs = 1000
        await new Promise((resolve) => setTimeout(resolve, 10))

        assert.isEqual(
            numMessages,
            0,
            'Streamed samples while signal was lost!'
        )
    }

    @test()
    protected static async resumesStreamingAfterTheGapOnceReconnected() {
        DemoWebSocket.reconnectAfterMs = 20
        DemoWebSocket.resumeDataAfterMs = 0
        await this.startMuse()
        const eegSocket = await this.openEegSocket()

        DemoWebSocket.loseSignal()
        this.nowMs = 1000
        await new Promise((resolve) => setTimeout(resolve, 40))

        const data = this.nextMessageOn(eegSocket)
        this.nowMs = 1500

        const { timestamps } = await data

        assert.isEqualDeep(
            [timestamps[0], timestamps.length],
            [1, 128],
            'Did not resume streaming after the gap once reconnected!'
        )
    }

    @test()
    protected static async streamsNothingWhileItsClockIsFrozen() {
        await this.startMuse()
        const eegSocket = await this.openEegSocket()

        let numMessages = 0
        eegSocket.onmessage = () => numMessages++

        DemoWebSocket.setIsClockFrozen(true)
        this.nowMs = 1000
        await new Promise((resolve) => setTimeout(resolve, 10))

        assert.isEqual(
            numMessages,
            0,
            'Streamed samples while its clock was frozen!'
        )
    }

    @test()
    protected static async carriesOnWithoutAGapOnceItsClockIsUnfrozen() {
        await this.startMuse()
        const eegSocket = await this.openEegSocket()

        DemoWebSocket.setIsClockFrozen(true)
        this.nowMs = 5000
        DemoWebSocket.setIsClockFrozen(true)
        this.nowMs = 9000
        DemoWebSocket.setIsClockFrozen(false)

        const data = this.nextMessageOn(eegSocket)
        this.nowMs = 9500

        const { timestamps } = await data

        assert.isEqualDeep(
            [timestamps[0], timestamps.length],
            [0, 128],
            'Did not carry on without a gap once its clock was unfrozen!'
        )
    }

    @test()
    protected static async tellsTheTimeOnItsClock() {
        this.nowMs = 1000
        DemoWebSocket.skipAhead(500)
        DemoWebSocket.setIsClockFrozen(true)
        this.nowMs = 4000

        assert.isEqual(
            DemoWebSocket.now(),
            1500,
            'Did not tell the time on its clock!'
        )
    }

    @test()
    protected static async streamsNothingWithoutARunningSession() {
        const eegSocket = this.socketOn(8765)
        let numMessages = 0
        eegSocket.onmessage = () => numMessages++

        this.nowMs = 1000
        await new Promise((resolve) => setTimeout(resolve, 10))

        assert.isEqual(
            numMessages,
            0,
            'Streamed samples without a running session!'
        )
    }

    @test()
    protected static async savesAProtocolUnderAFileNameFromItsName() {
        const reply = await this.command({
            command: 'saveProtocol',
            protocol: { schemaVersion: 1, name: 'Evening Walk', devices: [] },
        })

        assert.isEqualDeep(
            reply,
            {
                fileName: 'evening-walk.json',
                filePath: '~/Personomic/Protocols/evening-walk.json',
            },
            'Did not save a protocol under a file name from its name!'
        )
    }

    @test()
    protected static async keepsTheFileNameOfAProtocolSavedAgain() {
        const { fileName } = await this.command({
            command: 'saveProtocol',
            fileName: 'muse-meditation.json',
            protocol: { schemaVersion: 1, name: 'Renamed', devices: [] },
        })

        assert.isEqual(
            fileName,
            'muse-meditation.json',
            'Did not keep the file name of a protocol saved again!'
        )
    }

    @test()
    protected static async choosesTheRecordingsFolder() {
        const { directory } = await this.command({
            command: 'chooseDirectory',
        })

        assert.isEqual(
            directory,
            '~/Personomic/Recordings',
            'Did not choose the recordings folder!'
        )
    }

    @test()
    protected static async firesCloseWhenClosed() {
        const socket = this.socketOn(8763)
        let wasClosed = false
        socket.onclose = () => (wasClosed = true)

        socket.close()

        assert.isTrue(wasClosed, 'Did not fire close when closed!')
    }

    private static socketOn(port: number) {
        const socket = new DemoWebSocket(`ws://localhost:${port}`)
        this.sockets.push(socket)
        return socket
    }

    private static async openEegSocket() {
        const eegSocket = this.socketOn(8765)
        await new Promise<void>((resolve) => (eegSocket.onopen = resolve))
        return eegSocket
    }

    private static startZephyr() {
        return this.command({
            command: 'start',
            devices: [{ deviceName: 'Zephyr BioHarness 3' }],
        })
    }

    private static get zephyrValuesPerMinute() {
        return (
            60 *
            simulatedDeviceOf('Zephyr BioHarness 3')!.streams.reduce(
                (sum, stream) =>
                    sum + stream.sampleRateHz * stream.channelNames.length,
                0
            )
        )
    }

    private static async chunksAfterSkipping(ms: number) {
        await this.command({
            command: 'start',
            devices: [{ deviceName: 'Zephyr BioHarness 3' }],
        })
        const ecgSocket = await this.openEegSocket()
        const expected = (ms / 1000) * 250

        return new Promise<{ samples: number[]; timestamps: number[] }[]>(
            (resolve) => {
                const chunks: { samples: number[]; timestamps: number[] }[] = []
                let numReceived = 0

                ecgSocket.onmessage = (event) => {
                    const chunk = JSON.parse(event.data)
                    chunks.push(chunk)
                    numReceived += chunk.timestamps.length

                    if (numReceived >= expected) {
                        resolve(chunks)
                    }
                }

                DemoWebSocket.skipAhead(ms)
            }
        )
    }

    private static nextMessageOn(socket: DemoWebSocket) {
        return new Promise<any>((resolve) => {
            socket.onmessage = (event) => resolve(JSON.parse(event.data))
        })
    }

    private static command(message: object) {
        const socket = this.socketOn(8763)
        const reply = this.nextMessageOn(socket)

        socket.onopen = () => socket.send(JSON.stringify(message))

        return reply
    }

    private static startMuse() {
        return this.command({
            command: 'start',
            devices: [this.museRequest],
            xdfRecordPath: this.recordPath,
        })
    }

    private static streamSummaryOf(status: any) {
        return status.devices.map(({ deviceName, state, streams }: any) => ({
            deviceName,
            state,
            streams: streams.map((stream: any) => [
                stream.type,
                stream.listenPort,
                stream.sampleRateHz,
                stream.channelNames.length,
            ]),
        }))
    }

    private static readonly museRequest = {
        deviceName: 'Muse S Gen 2',
        identifier: '5F2B7A1E-9C3D-4E8B-A6F0-2D1C3B4A5E6F',
    }

    private static readonly scannedMuse = {
        value: '5F2B7A1E-9C3D-4E8B-A6F0-2D1C3B4A5E6F',
        source: 'MuseS-6A8C',
    }

    private static readonly recordPath = '~/Personomic/demo_2026-10-21.xdf'
}
