import {
    alphaStrengthAt,
    blinkAt as livingBlinkAt,
    driftAt,
    heartbeatTimeAt,
    motionAt,
    noiseAt,
} from './simulatedBody'

export const simulatedMuseModel = 'Muse S Gen 2'

export const simulatedMuse = {
    uuid: '5F2B7A1E-9C3D-4E8B-A6F0-2D1C3B4A5E6F',
    bleName: 'MuseS-6A8C',
}

export const simulatedLoopSeconds = 10

function museStreamsOf(body: SimulatedBody): SimulatedStream[] {
    return [
        {
            type: 'EEG',
            channelNames: [
                'EEG_TP10',
                'EEG_AF8',
                'EEG_TP9',
                'EEG_AF7',
                'EEG_AUX',
            ],
            sampleRateHz: 256,
            sampleAt: (index) => {
                const t = index / 256
                const motion = body.motionAt(t)

                return [0, 1, 2, 3, 4].map((channel) =>
                    channel === auxChannel
                        ? 4 * noiseAt(index, channel) + 40 * motion
                        : body.brainwavesAt(t, channel) +
                          body.blinkAt(t, channel) +
                          6 * noiseAt(index, channel) +
                          8 * body.driftAt(t, channel) +
                          80 * motion * (channel % 2 === 0 ? 1 : -0.7)
                )
            },
        },
        {
            type: 'PPG',
            channelNames: ['PPG_AMBIENT', 'PPG_INFRARED', 'PPG_RED'],
            sampleRateHz: 64,
            sampleAt: (index) => {
                const t = index / 64
                const pulse = body.pulseAt(t)
                const motion = body.motionAt(t)

                return [
                    30 +
                        0.5 * noiseAt(index, 10) +
                        2 * body.driftAt(t, 10) +
                        10 * motion,
                    1000 +
                        60 * pulse +
                        0.5 * noiseAt(index, 11) +
                        25 * body.driftAt(t, 11) +
                        150 * motion,
                    600 +
                        35 * pulse +
                        0.5 * noiseAt(index, 12) +
                        15 * body.driftAt(t, 12) +
                        90 * motion,
                ]
            },
        },
        {
            type: 'ACCEL',
            channelNames: ['X', 'Y', 'Z'],
            sampleRateHz: 52,
            sampleAt: (index) => {
                const t = index / 52
                const sway = body.swayAt(t)
                const motion = body.motionAt(t)

                return [
                    0.04 * sway + 0.003 * noiseAt(index, 20) + 0.3 * motion,
                    -0.02 * sway + 0.003 * noiseAt(index, 21) - 0.2 * motion,
                    0.99 + 0.003 * noiseAt(index, 22) + 0.15 * motion,
                ]
            },
        },
        {
            type: 'GYRO',
            channelNames: ['X', 'Y', 'Z'],
            sampleRateHz: 52,
            sampleAt: (index) => {
                const t = index / 52
                const sway = body.swayAt(t + 1.25)
                const motion = body.motionAt(t)

                return [
                    1.5 * sway + 0.3 * noiseAt(index, 30) + 40 * motion,
                    -0.8 * sway + 0.3 * noiseAt(index, 31) - 25 * motion,
                    0.3 * noiseAt(index, 32) + 15 * motion,
                ]
            },
        },
    ]
}

export const loopingMuseStreams: SimulatedStream[] = museStreamsOf(
    steadyBodyOf()
).map((stream) => ({
    ...stream,
    sampleAt: (index) =>
        stream.sampleAt(index % (simulatedLoopSeconds * stream.sampleRateHz)),
}))

const simulatedMuseStreams = museStreamsOf(livingBody())

export default simulatedMuseStreams

const auxChannel = 4

const frontalChannels = [1, 3]

export function brainwavesAt(
    t: number,
    channel: number,
    alphaStrength = 0.6 + 0.4 * Math.sin(2 * Math.PI * 0.1 * t)
) {
    const phase = channel * 0.7

    return (
        14 * alphaStrength * Math.sin(2 * Math.PI * 10 * t + phase) +
        6 * Math.sin(2 * Math.PI * 6 * t + 2 * phase) +
        3 * Math.sin(2 * Math.PI * 21 * t + 3 * phase)
    )
}

function steadyBlinkAt(t: number, channel: number) {
    const secondsBetweenBlinks = 5
    const sinceBlink = (t % secondsBetweenBlinks) - 3

    return frontalChannels.includes(channel)
        ? -120 * Math.exp(-((sinceBlink / 0.12) ** 2))
        : 0
}

export function pulseAt(t: number) {
    const beatsPerSecond = 1.1
    const breathingVariation = 0.04 * Math.sin(2 * Math.PI * 0.2 * t)
    const beatPhase = (t * beatsPerSecond + breathingVariation) % 1

    const peakPhase = 0.15

    return beatPhase < peakPhase
        ? Math.sin((Math.PI / 2) * (beatPhase / peakPhase)) ** 2
        : Math.exp(-(beatPhase - peakPhase) / 0.18)
}

export function swayAt(t: number) {
    return (
        Math.sin(2 * Math.PI * 0.2 * t) + 0.3 * Math.sin(2 * Math.PI * 0.1 * t)
    )
}

export interface SimulatedStream {
    type: string
    channelNames: string[]
    sampleRateHz: number
    sampleAt: (index: number) => number[]
}

export interface SimulatedBody {
    brainwavesAt: (t: number, channel: number) => number
    blinkAt: (t: number, channel: number) => number
    pulseAt: (t: number) => number
    swayAt: (t: number) => number
    motionAt: (t: number) => number
    driftAt: (t: number, channel: number) => number
}

function steadyBodyOf(): SimulatedBody {
    return {
        brainwavesAt: (t, channel) => brainwavesAt(t, channel),
        blinkAt: steadyBlinkAt,
        pulseAt,
        swayAt,
        motionAt: () => 0,
        driftAt: () => 0,
    }
}

export function livingBody(): SimulatedBody {
    return {
        brainwavesAt: (t, channel) =>
            brainwavesAt(t, channel, alphaStrengthAt(t)),
        blinkAt: livingBlinkAt,
        pulseAt: (t) => pulseAt(heartbeatTimeAt(t)),
        swayAt,
        motionAt,
        driftAt,
    }
}
