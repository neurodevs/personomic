import { test, assert } from '@neurodevs/node-tdd'

import { DEVICE_NAMES } from '@neurodevs/node-biosensors/build/types.js'

import simulatedDeviceOf from '../../demo/simulatedDevices'
import { SimulatedStream } from '../../demo/simulatedMuse'
import AbstractPackageTest from '../AbstractPackageTest'

export default class SimulatedDevicesTest extends AbstractPackageTest {
    @test()
    protected static async simulatesEveryBiosensor() {
        const unsimulated = DEVICE_NAMES.filter(
            (name) => simulatedDeviceOf(name) === undefined
        )

        assert.isEqualDeep(unsimulated, [], 'Did not simulate every biosensor!')
    }

    @test()
    protected static async simulatesNothingForAnUnknownDevice() {
        assert.isEqual(
            simulatedDeviceOf('Toaster 3000'),
            undefined,
            'Simulated a device that does not exist!'
        )
    }

    @test()
    protected static async simulatesTheStreamsOfEachBiosensor() {
        assert.isEqualDeep(
            Object.fromEntries(
                DEVICE_NAMES.map((name) => [
                    name,
                    simulatedDeviceOf(name)!.streams.map(
                        ({ type, channelNames, sampleRateHz }) => [
                            type,
                            channelNames.length,
                            Math.round(sampleRateHz * 100) / 100,
                        ]
                    ),
                ])
            ),
            {
                'Cognionics Quick-20r': [
                    ['EEG', 20, 500],
                    ['ACCEL', 3, 500],
                ],
                'Govee Thermohygrometer H5074': [
                    ['Temperature', 1, 0.5],
                    ['Humidity', 1, 0.5],
                    ['Battery', 1, 0.5],
                ],
                'Muse S Athena': [
                    ['EEG', 8, 256],
                    ['PPG', 16, 64],
                    ['IMU', 6, 52],
                ],
                'Muse S Gen 2': this.fiveChannelMuse,
                'Muse S Gen 1': this.fiveChannelMuse,
                'Muse 2': this.fourChannelMuse,
                'Muse 1 Gen 2': this.fourChannelMuse,
                'OpenBCI Cyton': [
                    ['ExG', 8, 250],
                    ['ACCEL', 3, 25],
                ],
                'Polar H10': [
                    ['ECG', 1, 130],
                    ['ACCEL', 3, 50],
                    ['HR', 1, 1],
                    ['RR', 1, 1],
                ],
                'Polar H9': [
                    ['HR', 1, 1],
                    ['RR', 1, 1],
                ],
                'Zephyr BioHarness 3': [
                    ['ECG', 1, 250],
                    ['RESP', 1, 17.86],
                    ['ACCEL', 3, 50],
                    ['RR', 1, 17.86],
                ],
            },
            'Did not simulate the streams of each biosensor!'
        )
    }

    @test()
    protected static async namesCytonExgByTheChosenType() {
        const [exg] = simulatedDeviceOf('OpenBCI Cyton', {
            exgType: 'EMG',
        })!.streams

        assert.isEqual(exg.type, 'EMG', 'Did not name Cyton ExG by its type!')
    }

    @test()
    protected static async leavesOutDisabledStreams() {
        assert.isEqualDeep(
            [
                this.typesOf('Zephyr BioHarness 3', ['Respiration', 'RtoR']),
                this.typesOf('Polar H10', ['HeartRate', 'Accelerometer']),
                this.typesOf('Muse S Gen 2', ['EEG', 'Gyroscope']),
                this.typesOf('OpenBCI Cyton', ['ExG']),
                this.typesOf('Govee Thermohygrometer H5074', ['Battery']),
                this.typesOf('Cognionics Quick-20r', ['Accelerometer']),
            ],
            [
                ['ECG', 'ACCEL'],
                ['ECG', 'RR'],
                ['PPG', 'ACCEL'],
                ['ACCEL'],
                ['Temperature', 'Humidity'],
                ['EEG'],
            ],
            'Did not leave out disabled streams!'
        )
    }

    @test()
    protected static async keepsAthenaImuUntilBothItsSensorsAreDisabled() {
        assert.isEqualDeep(
            [
                this.typesOf('Muse S Athena', ['Gyroscope']),
                this.typesOf('Muse S Athena', ['Gyroscope', 'Accelerometer']),
            ],
            [
                ['EEG', 'PPG', 'IMU'],
                ['EEG', 'PPG'],
            ],
            'Did not keep the Athena IMU until both its sensors were disabled!'
        )
    }

    @test()
    protected static async ordersAthenaOpticsLikeTheRealDevice() {
        const { channelNames } = simulatedDeviceOf(
            'Muse S Athena'
        )!.streams.find(({ type }) => type === 'PPG')!

        assert.isEqualDeep(
            channelNames,
            ['RED', 'AMB', 'NIR', 'IR'].flatMap((light) =>
                ['LI', 'RI', 'LO', 'RO'].map(
                    (sensor) => `OPTICS_${sensor}_${light}`
                )
            ),
            'Did not order Athena optics like the real device!'
        )
    }

    @test()
    protected static async givesOneValuePerChannelForEachSample() {
        this.eachStream(({ deviceName, type, channelNames, sampleAt }) => {
            assert.isEqual(
                sampleAt(100).length,
                channelNames.length,
                `Did not give one value per channel for ${deviceName} ${type}!`
            )
        })
    }

    @test()
    protected static async givesOnlyFiniteValues() {
        this.eachStream(({ deviceName, type, sampleAt }) => {
            for (const index of [0, 1, 99, 5000]) {
                assert.isTrue(
                    sampleAt(index).every(Number.isFinite),
                    `Gave a non-finite ${deviceName} ${type} value!`
                )
            }
        })
    }

    @test()
    protected static async givesAnIdentifierToScanForEachBiosensor() {
        const withoutIdentifier = DEVICE_NAMES.filter(
            (name) => !simulatedDeviceOf(name)!.identifier.value
        )

        assert.isEqualDeep(
            withoutIdentifier,
            [],
            'Did not give an identifier for each biosensor!'
        )
    }

    @test()
    protected static async beatsAboutOnceASecondInZephyrEcg() {
        const [ecg] = simulatedDeviceOf('Zephyr BioHarness 3')!.streams
        const values = Array.from({ length: 250 * 60 }, (_, index) => {
            return ecg.sampleAt(index)[0]
        })
        const threshold = Math.max(...values) * 0.6
        const numBeats = values.filter(
            (value, i) =>
                value > threshold &&
                value > values[i - 1] &&
                value >= values[i + 1]
        ).length

        assert.isTrue(
            numBeats >= 60 && numBeats <= 72,
            `Beat ${numBeats} times a minute instead of about once a second!`
        )
    }

    private static typesOf(deviceName: string, disableStreams: string[]) {
        return simulatedDeviceOf(deviceName, { disableStreams })!.streams.map(
            ({ type }) => type
        )
    }

    private static eachStream(
        check: (stream: SimulatedStream & { deviceName: string }) => void
    ) {
        DEVICE_NAMES.forEach((deviceName) =>
            simulatedDeviceOf(deviceName)!.streams.forEach((stream) =>
                check({ ...stream, deviceName })
            )
        )
    }

    private static readonly fiveChannelMuse = [
        ['EEG', 5, 256],
        ['PPG', 3, 64],
        ['ACCEL', 3, 52],
        ['GYRO', 3, 52],
    ]

    private static readonly fourChannelMuse = [
        ['EEG', 4, 256],
        ['PPG', 3, 64],
        ['ACCEL', 3, 52],
        ['GYRO', 3, 52],
    ]
}
