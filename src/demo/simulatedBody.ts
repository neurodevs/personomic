export function heartbeatTimeAt(t: number) {
    return (
        t +
        0.4 * Math.sin((2 * Math.PI * t) / 53) +
        0.5 * Math.sin((2 * Math.PI * t) / 139 + 1) +
        3 * Math.sin((2 * Math.PI * t) / 400 + 2) +
        6 * Math.sin((2 * Math.PI * t) / 900 + 4) +
        0.03 * smoothNoiseAt(t, 0.9, seeds.beatJitter)
    )
}

export function motionAt(t: number) {
    const slot = Math.floor(t / secondsPerMotionSlot)

    if (chanceAt(slot, seeds.motionChance) >= motionChancePerSlot) {
        return 0
    }

    const start =
        slot * secondsPerMotionSlot +
        chanceAt(slot, seeds.motionStart) * (secondsPerMotionSlot - 2)
    const duration = 0.5 + 1.5 * chanceAt(slot, seeds.motionDuration)
    const progress = (t - start) / duration

    return progress > 0 && progress < 1
        ? Math.sin(Math.PI * progress) *
              smoothNoiseAt(t, 0.15, seeds.motionShape)
        : 0
}

export function blinkAt(t: number, channel: number) {
    if (!frontalChannels.includes(channel)) {
        return 0
    }

    const second = Math.floor(t)
    let blink = 0

    for (const slot of [second - 1, second, second + 1]) {
        if (chanceAt(slot, seeds.blinkChance) < blinkChancePerSecond) {
            const center = slot + 0.2 + 0.6 * chanceAt(slot, seeds.blinkTime)
            blink += -120 * Math.exp(-(((t - center) / 0.12) ** 2))
        }
    }

    return blink
}

export function driftAt(t: number, channel: number) {
    return (
        0.5 * smoothNoiseAt(t, 45, seeds.sharedDrift) +
        0.3 * smoothNoiseAt(t, 60, seeds.channelDrift + channel) +
        0.2 * smoothNoiseAt(t, 8, seeds.quickDrift + channel)
    )
}

export function alphaStrengthAt(t: number) {
    return 0.6 + 0.4 * smoothNoiseAt(t, 6, seeds.alpha)
}

function smoothNoiseAt(t: number, secondsPerKnot: number, seed: number) {
    const position = t / secondsPerKnot
    const knot = Math.floor(position)
    const blend = (1 - Math.cos(Math.PI * (position - knot))) / 2

    return noiseAt(knot, seed) * (1 - blend) + noiseAt(knot + 1, seed) * blend
}

function chanceAt(slot: number, seed: number) {
    return (noiseAt(slot, seed) + 1) / 2
}

const secondsPerMotionSlot = 10
const motionChancePerSlot = 0.15
const blinkChancePerSecond = 0.25
const frontalChannels = [1, 3]

const seeds = {
    beatJitter: 1001,
    motionChance: 1002,
    motionStart: 1003,
    motionDuration: 1004,
    motionShape: 1005,
    blinkChance: 1006,
    blinkTime: 1007,
    sharedDrift: 1008,
    alpha: 1009,
    channelDrift: 1100,
    quickDrift: 1200,
}

export function noiseAt(index: number, channel: number) {
    let hash = Math.imul(index ^ 0x9e3779b9, 0x85ebca6b)
    hash ^= Math.imul(channel + 1, 0xc2b2ae35)
    hash ^= hash >>> 13
    hash = Math.imul(hash, 0x27d4eb2d)
    hash ^= hash >>> 15

    return ((hash >>> 0) / 0xffffffff) * 2 - 1
}
