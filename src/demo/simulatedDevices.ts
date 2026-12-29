import { driftAt, heartbeatTimeAt, motionAt, noiseAt } from './simulatedBody'
import simulatedMuseStreams, {
    SimulatedStream,
    livingBody,
    simulatedMuse,
} from './simulatedMuse'

export default function simulatedDeviceOf(
    deviceName: string,
    options: SimulatedDeviceOptions = {}
): SimulatedDevice | undefined {
    const { exgType = 'ExG', disableStreams = [] } = options
    const device = simulatorsByDeviceName[deviceName]?.(exgType)

    return (
        device && {
            ...device,
            streams: device.streams.filter(
                ({ toggles }) =>
                    !toggles.every((toggle) => disableStreams.includes(toggle))
            ),
        }
    )
}

const simulatedMuseIdentifier = {
    value: simulatedMuse.uuid,
    source: simulatedMuse.bleName,
}

const fiveChannelMuse = () => ({
    identifier: simulatedMuseIdentifier,
    streams: simulatedMuseStreams.map(withTogglesOfItsType),
})

const fourChannelMuse = () => ({
    identifier: simulatedMuseIdentifier,
    streams: simulatedMuseStreams
        .map((stream) =>
            stream.type === 'EEG' ? withoutMuseAuxChannel(stream) : stream
        )
        .map(withTogglesOfItsType),
})

const simulatorsByDeviceName: Record<
    string,
    (exgType: string) => SimulatedDevice
> = {
    'Cognionics Quick-20r': () => ({
        identifier: { value: 'CGX-QR20-0418', source: 'Quick-20r' },
        streams: [
            streamOf('EEG', cgxEegChannels, 500, (t, index) =>
                cgxEegChannels.map(
                    (_, channel) =>
                        eegAt(t, channel) + 6 * noiseAt(index, channel + 40)
                )
            ),
            streamOf('ACCEL', ['X_ACCEL', 'Y_ACCEL', 'Z_ACCEL'], 500, (t, i) =>
                accelerationAt(t, i)
            ),
        ],
    }),
    'Govee Thermohygrometer H5074': () => ({
        identifier: {
            value: '8C1E4F2A-6B3D-4A7E-9F10-5D2C8B7A6E31',
            source: 'Govee_H5074_A1B2',
        },
        streams: [
            streamOf('Temperature', ['Temperature'], goveeRateHz, (t) => [
                round(22.4 + 0.3 * Math.sin((2 * Math.PI * t) / 600)),
            ]),
            streamOf('Humidity', ['Humidity'], goveeRateHz, (t) => [
                round(45 + 2 * Math.sin((2 * Math.PI * t) / 900)),
            ]),
            streamOf('Battery', ['Battery'], goveeRateHz, () => [87]),
        ],
    }),
    'Muse S Athena': () => ({
        identifier: {
            value: '7A3C9E1F-2B4D-4C6E-8A0B-1D3F5E7C9A2B',
            source: 'MuseS-A7F1',
        },
        streams: [
            streamOf('EEG', athenaEegChannels, 256, (_, index) => {
                const [tp10, af8, tp9, af7] =
                    museStreamOf('EEG').sampleAt(index)
                const aux = [0, 1, 2, 3].map(
                    (channel) => 4 * noiseAt(index, channel + 50)
                )

                return [tp9, af7, af8, tp10, ...aux]
            }),
            streamOf('PPG', athenaOpticsChannels, 64, (t, index) =>
                athenaOpticsChannels.map((name, channel) =>
                    opticsAt(name, t, noiseAt(index, channel + 60), channel)
                )
            ),
            streamOf('IMU', athenaImuChannels, 52, (_, index) => [
                ...museStreamOf('ACCEL').sampleAt(index),
                ...museStreamOf('GYRO').sampleAt(index),
            ]),
        ],
    }),
    'Muse S Gen 2': fiveChannelMuse,
    'Muse S Gen 1': fiveChannelMuse,
    'Muse 2': fourChannelMuse,
    'Muse 1 Gen 2': fourChannelMuse,
    'OpenBCI Cyton': (exgType) => ({
        identifier: { value: 'DM00Q7XK', source: 'OpenBCI Cyton Dongle' },
        streams: [
            {
                ...streamOf(exgType, cytonChannels, 250, (t, index) =>
                    cytonChannels.map(
                        (_, channel) =>
                            exgAt(exgType, t, channel) +
                            4 * noiseAt(index, channel + 70)
                    )
                ),
                toggles: ['ExG'],
            },
            streamOf('ACCEL', ['X', 'Y', 'Z'], 25, (t, index) =>
                accelerationAt(t, index)
            ),
        ],
    }),
    'Polar H10': () => ({
        identifier: {
            value: '4E9B2D7C-8A15-4F3E-B6D0-2C7A91E5F048',
            source: 'Polar H10 A3F52B1C',
        },
        streams: [
            streamOf('ECG', ['ECG'], 130, (t, index) => [
                ecgAt(t) + 0.02 * noiseAt(index, 83) + 0.4 * motionAt(t),
            ]),
            streamOf('ACCEL', ['X', 'Y', 'Z'], 50, (t, index) => {
                const [x, y, z] = accelerationAt(t, index)
                return [-z, x, y]
            }),
            ...polarHeartStreams(),
        ],
    }),
    'Polar H9': () => ({
        identifier: {
            value: 'B1F6083A-5D2E-4C97-A4E8-70C3D9126FB5',
            source: 'Polar H9 C81D4E27',
        },
        streams: polarHeartStreams(),
    }),
    'Zephyr BioHarness 3': () => ({
        identifier: {
            value: 'A0:E6:F8:5B:3C:21',
            source: 'BH BHT021455',
        },
        streams: [
            streamOf('ECG', ['ECG'], 250, (t, index) => [
                ecgAt(t) + 0.02 * noiseAt(index, 80) + 0.4 * motionAt(t),
            ]),
            streamOf('RESP', ['Respiration'], zephyrSlowRateHz, (t, index) => [
                512 +
                    180 * Math.sin(2 * Math.PI * 0.25 * t) +
                    4 * noiseAt(index, 81) +
                    40 * driftAt(t, 81) +
                    120 * motionAt(t),
            ]),
            streamOf('ACCEL', ['X', 'Y', 'Z'], 50, (t, index) => {
                const [x, y, z] = accelerationAt(t, index)
                return [-z, x, y]
            }),
            streamOf('RR', ['RtoR'], zephyrSlowRateHz, (t) => [
                Math.round(rtorMsAt(t)),
            ]),
        ],
    }),
}

const goveeRateHz = 0.5

const polarHeartRateHz = 1

const zephyrSlowRateHz = 1000 / 56

const heartBeatsPerSecond = 1.1

const cgxEegChannels = [
    'F7',
    'Fp1',
    'Fp2',
    'F8',
    'F3',
    'Fz',
    'F4',
    'C3',
    'Cz',
    'P8',
    'P7',
    'Pz',
    'P4',
    'T3',
    'P3',
    'O1',
    'O2',
    'C4',
    'T4',
    'A2',
]

const cytonChannels = ['CH1', 'CH2', 'CH3', 'CH4', 'CH5', 'CH6', 'CH7', 'CH8']

const athenaEegChannels = [
    'EEG_TP9',
    'EEG_AF7',
    'EEG_AF8',
    'EEG_TP10',
    'AUX_1',
    'AUX_2',
    'AUX_3',
    'AUX_4',
]

const athenaImuChannels = [
    'ACC_X',
    'ACC_Y',
    'ACC_Z',
    'GYRO_X',
    'GYRO_Y',
    'GYRO_Z',
]

const athenaOpticsChannels = [
    'OPTICS_LI_RED',
    'OPTICS_RI_RED',
    'OPTICS_LO_RED',
    'OPTICS_RO_RED',
    'OPTICS_LI_AMB',
    'OPTICS_RI_AMB',
    'OPTICS_LO_AMB',
    'OPTICS_RO_AMB',
    'OPTICS_LI_NIR',
    'OPTICS_RI_NIR',
    'OPTICS_LO_NIR',
    'OPTICS_RO_NIR',
    'OPTICS_LI_IR',
    'OPTICS_RI_IR',
    'OPTICS_LO_IR',
    'OPTICS_RO_IR',
]

function polarHeartStreams() {
    return [
        streamOf('HR', ['HeartRate'], polarHeartRateHz, (t) => [
            Math.round(60000 / rtorMsAt(t)),
        ]),
        streamOf('RR', ['RtoR'], polarHeartRateHz, (t) => [rtorMsAt(t)]),
    ]
}

function rtorMsAt(t: number) {
    return 1000 / heartBeatsPerSecondAt(t) + 40 * breathingAt(t)
}

function streamOf(
    type: string,
    channelNames: string[],
    sampleRateHz: number,
    sampleAtTime: (t: number, index: number) => number[]
): SimulatedDeviceStream {
    return {
        type,
        channelNames,
        sampleRateHz,
        sampleAt: (index) => sampleAtTime(index / sampleRateHz, index),
        toggles: togglesOfType(type),
    }
}

function withTogglesOfItsType(stream: SimulatedStream): SimulatedDeviceStream {
    return { ...stream, toggles: togglesOfType(stream.type) }
}

function togglesOfType(type: string) {
    return togglesByType[type] ?? [type]
}

const togglesByType: Record<string, string[]> = {
    ACCEL: ['Accelerometer'],
    GYRO: ['Gyroscope'],
    HR: ['HeartRate'],
    IMU: ['Accelerometer', 'Gyroscope'],
    RESP: ['Respiration'],
    RR: ['RtoR'],
}

function museStreamOf(type: string) {
    return simulatedMuseStreams.find((stream) => stream.type === type)!
}

function withoutMuseAuxChannel(eeg: SimulatedStream): SimulatedStream {
    return {
        ...eeg,
        channelNames: eeg.channelNames.slice(0, 4),
        sampleAt: (index) => eeg.sampleAt(index).slice(0, 4),
    }
}

function opticsAt(
    channelName: string,
    t: number,
    noise: number,
    channel: number
) {
    const [baseline, pulseHeight] = channelName.endsWith('_NIR')
        ? [1200, 50]
        : channelName.endsWith('_IR')
          ? [1000, 60]
          : channelName.endsWith('_RED')
            ? [600, 35]
            : [30, 0]

    const movementScale = baseline / 8

    return (
        baseline +
        pulseHeight * body.pulseAt(t) +
        0.5 * noise +
        (movementScale / 6) * driftAt(t, channel + 60) +
        movementScale * motionAt(t)
    )
}

function eegAt(t: number, channel: number) {
    return (
        body.brainwavesAt(t, channel) +
        8 * driftAt(t, channel + 40) +
        80 * motionAt(t) * (channel % 2 === 0 ? 1 : -0.7)
    )
}

function exgAt(exgType: string, t: number, channel: number) {
    switch (exgType) {
        case 'ECG':
            return 1000 * ecgAt(t + 0.004 * channel)
        case 'EMG':
            return 40 * muscleBurstAt(t) * Math.sin(2 * Math.PI * 87 * t)
        default:
            return eegAt(t, channel)
    }
}

function muscleBurstAt(t: number) {
    const secondsBetweenBursts = 4
    return t % secondsBetweenBursts < 1.5 ? 1 : 0.1
}

function ecgAt(t: number) {
    const phase =
        (heartbeatTimeAt(t) * heartBeatsPerSecond + 0.04 * breathingAt(t)) % 1

    return (
        wave(phase, 0.1, 0.025, 0.15) +
        wave(phase, 0.18, 0.008, -0.1) +
        wave(phase, 0.2, 0.01, 1.2) +
        wave(phase, 0.22, 0.01, -0.25) +
        wave(phase, 0.45, 0.05, 0.3)
    )
}

function wave(phase: number, center: number, width: number, height: number) {
    return height * Math.exp(-(((phase - center) / width) ** 2))
}

function heartBeatsPerSecondAt(t: number) {
    const span = 0.05
    const beatTimePassed = heartbeatTimeAt(t + span) - heartbeatTimeAt(t - span)

    return (heartBeatsPerSecond * beatTimePassed) / (2 * span)
}

function breathingAt(t: number) {
    return Math.sin(2 * Math.PI * 0.2 * t)
}

function accelerationAt(t: number, index: number) {
    const sway = body.swayAt(t)
    const motion = motionAt(t)

    return [
        0.04 * sway + 0.003 * noiseAt(index, 90) + 0.3 * motion,
        -0.02 * sway + 0.003 * noiseAt(index, 91) - 0.2 * motion,
        0.99 + 0.003 * noiseAt(index, 92) + 0.15 * motion,
    ]
}

const body = livingBody()

function round(value: number) {
    return Math.round(value * 100) / 100
}

export interface SimulatedDevice {
    identifier: { value: string; source: string }
    streams: SimulatedDeviceStream[]
}

export interface SimulatedDeviceStream extends SimulatedStream {
    toggles: string[]
}

export interface SimulatedDeviceOptions {
    exgType?: string
    disableStreams?: string[]
}
