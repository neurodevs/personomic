import React from 'react'

const ContactCheck: React.FC<ContactCheckProps> = ({ readings }) => (
    <div className="contact-check">
        <svg
            className="contact-check__head"
            viewBox="0 0 200 220"
            aria-hidden="true"
        >
            <path
                className="contact-check__outline"
                d="M86 26 L100 8 L114 26"
            />
            <ellipse
                className="contact-check__outline"
                cx="16"
                cy="118"
                rx="9"
                ry="20"
            />
            <ellipse
                className="contact-check__outline"
                cx="184"
                cy="118"
                rx="9"
                ry="20"
            />
            <ellipse
                className="contact-check__outline"
                cx="100"
                cy="118"
                rx="80"
                ry="94"
            />
            <path
                className="contact-check__band"
                d="M26 153 C4 75 50 31 100 31 S196 75 174 153"
            />
            <text className="contact-check__side" x="52" y="122">
                Left
            </text>
            <text className="contact-check__side" x="148" y="122">
                Right
            </text>
            {readings.map(({ channel, level }) => (
                <circle
                    key={channel}
                    className={`contact-check__light contact-check__light--${level}`}
                    data-channel={channel}
                    data-level={level}
                    cx={museSensors[channel].x}
                    cy={museSensors[channel].y}
                    r="9"
                />
            ))}
        </svg>
        <div className="contact-check__details">
            <ul className="contact-check__sensors">
                {readings.map(({ channel, level, microvolts }) => (
                    <li key={channel} className="contact-check__sensor">
                        <span
                            className={`contact-check__dot contact-check__light--${level}`}
                            aria-hidden="true"
                        />
                        <span className="contact-check__channel">
                            {channel}
                        </span>
                        <span className="contact-check__place">
                            {museSensors[channel].place}
                        </span>
                        <span className="contact-check__microvolts">
                            {microvolts !== undefined &&
                                `${microvolts === 0 ? `<${microvoltStep}` : microvolts} µV`}
                        </span>
                        <span className="contact-check__level">
                            {levelLabels[level]}
                        </span>
                        {(level === 'fair' || level === 'poor') && (
                            <span className="contact-check__hint">
                                {museSensors[channel].hint}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
            <p className="contact-check__basis">
                Estimated from how much each signal varies.
                Aim for {goodUpToMicrovolts} µV or less. Muse does not measure
                impedance.
            </p>
        </div>
    </div>
)

export default ContactCheck

const levelLabels: Record<ContactLevel, string> = {
    good: 'Good',
    fair: 'Fair',
    poor: 'Poor',
    measuring: 'Measuring…',
    waiting: 'No data',
}

const foreheadHint = 'Dampen the skin and sensor, then sit the band flat'
const earHint = 'Dampen the sensor and press it to bare skin'

const museSensors: Record<string, MuseSensor> = {
    TP9: { place: 'Behind left ear', hint: earHint, x: 26, y: 153 },
    AF7: { place: 'Left forehead', hint: foreheadHint, x: 62, y: 41 },
    AF8: { place: 'Right forehead', hint: foreheadHint, x: 138, y: 41 },
    TP10: { place: 'Behind right ear', hint: earHint, x: 174, y: 153 },
}

export function contactReadingsOf(signal: ContactSignal): ContactReading[] {
    const { deviceName, channelNames } = signal

    if (!deviceName.startsWith('Muse')) {
        return []
    }

    return Object.keys(museSensors)
        .filter((channel) => channelNames.includes(channel))
        .map((channel) => ({
            channel,
            ...ratingOf(channelNames.indexOf(channel), signal),
        }))
}

function ratingOf(
    channel: number,
    signal: ContactSignal
): Pick<ContactReading, 'level' | 'microvolts'> {
    if (!signal.isArriving) {
        return { level: 'waiting' }
    }

    const seconds = latestSecondsOf(channel, signal)

    if (seconds.length < minSecondsToRate) {
        return { level: 'measuring' }
    }

    const microvolts = toNearestStep(
        averageWithoutExtremesOf(seconds.map(brainBandMicrovoltsOf))
    )
    const shareAtLimits = averageWithoutExtremesOf(seconds.map(shareAtLimitsOf))

    return { level: levelOf(microvolts, shareAtLimits), microvolts }
}

function levelOf(microvolts: number, shareAtLimits: number): ContactLevel {
    if (shareAtLimits > maxShareAtLimits || microvolts > fairUpToMicrovolts) {
        return 'poor'
    }

    return microvolts > goodUpToMicrovolts ? 'fair' : 'good'
}

// From recorded sessions: worn sensors typically vary by 5 to 22 µV between 2
// and 40 Hz. Off the skin, 13 to 42% of samples are pinned at the limits. Mains
// hum is left out, since it can be strong even when contact is good.
const goodUpToMicrovolts = 40
const fairUpToMicrovolts = 150
const maxShareAtLimits = 0.1
const brainBandHz = { min: 2, max: 40 }

const microvoltStep = 10
const secondsRated = 6
const minSecondsToRate = 3

function latestSecondsOf(channel: number, signal: ContactSignal) {
    const { samples = [], timestamps = [], channelNames } = signal
    const samplesPerSecond = Math.round(signal.sampleRateHz)
    const end = endOfLastWholeSecondIn(timestamps)
    const numSeconds = Math.min(
        Math.floor(end / samplesPerSecond),
        secondsRated
    )

    return Array.from({ length: numSeconds }, (_, second) => {
        const start = end - (second + 1) * samplesPerSecond

        return Array.from(
            { length: samplesPerSecond },
            (_, i) => samples[(start + i) * channelNames.length + channel]
        )
    })
}

function endOfLastWholeSecondIn(timestamps: ArrayLike<number>) {
    const wholeSecond = Math.floor(timestamps[timestamps.length - 1])
    let end = timestamps.length

    while (end > 0 && timestamps[end - 1] >= wholeSecond) {
        end--
    }

    return end
}

function brainBandMicrovoltsOf(second: number[]) {
    const { cosines, sines } = turnOf(second.length)
    let power = 0

    for (let hz = brainBandHz.min; hz <= brainBandHz.max; hz++) {
        let real = 0
        let imaginary = 0

        for (let i = 0; i < second.length; i++) {
            const angle = (hz * i) % second.length
            real += second[i] * cosines[angle]
            imaginary += second[i] * sines[angle]
        }

        power += (2 * (real ** 2 + imaginary ** 2)) / second.length ** 2
    }

    return Math.sqrt(power)
}

const turnsByLength: Record<number, Turn> = {}

function turnOf(length: number) {
    turnsByLength[length] ??= {
        cosines: anglesOf(length).map(Math.cos),
        sines: anglesOf(length).map(Math.sin),
    }

    return turnsByLength[length]
}

function anglesOf(length: number) {
    return Array.from({ length }, (_, i) => (2 * Math.PI * i) / length)
}

function shareAtLimitsOf(second: number[]) {
    const max = Math.max(...second)
    const min = Math.min(...second)
    const atLimits = second.filter((value) => value === max || value === min)

    return atLimits.length / second.length
}

function averageWithoutExtremesOf(values: number[]) {
    const kept = [...values].sort((a, b) => a - b).slice(1, -1)
    return kept.reduce((sum, value) => sum + value, 0) / kept.length
}

function toNearestStep(microvolts: number) {
    return Math.round(microvolts / microvoltStep) * microvoltStep
}

export interface ContactCheckProps {
    readings: ContactReading[]
}

export type ContactLevel = 'good' | 'fair' | 'poor' | 'measuring' | 'waiting'

export interface ContactReading {
    channel: string
    level: ContactLevel
    microvolts?: number
}

export interface ContactSignal {
    deviceName: string
    channelNames: readonly string[]
    sampleRateHz: number
    samples?: ArrayLike<number>
    timestamps?: ArrayLike<number>
    isArriving: boolean
}

interface Turn {
    cosines: number[]
    sines: number[]
}

interface MuseSensor {
    place: string
    hint: string
    x: number
    y: number
}
