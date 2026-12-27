import {
    chunkAt,
    lengthAt,
    nameIn,
    numBytesOfMagic,
    samplesTag,
    streamHeaderTag,
} from './followRecordedStreams.ts'
import { deviceNamesOf } from './readXdfRecording.ts'

export default function reportOnRecording(
    bytes: Uint8Array,
    expectedStreamNames: readonly string[] = []
): RecordingReport {
    const { streams, isCutShort } = numericStreamsIn(bytes)
    const recorded = streams.filter(hasData)
    const cutShort = isCutShort
        ? [{ flag: 'Cut short', detail: 'The file was cut short.' }]
        : []

    if (recorded.length === 0) {
        return {
            summary: 'Empty',
            length: minutesAndSeconds(0),
            deviceNames: deviceNamesOf(streams),
            problems: [
                { flag: 'Empty', detail: 'No data recorded.' },
                ...cutShort,
            ],
            notes: [],
        }
    }

    const start = Math.min(...recorded.map(({ first }) => first))
    const end = Math.max(...recorded.map(({ last }) => last))
    const namesInFile = streams.map(({ name }) => name)
    const nameOf = shortNamesOf([...namesInFile, ...expectedStreamNames])

    const withoutData = [
        ...streams.filter((stream) => !hasData(stream)).map(({ name }) => name),
        ...expectedStreamNames.filter((name) => !namesInFile.includes(name)),
    ]
    const steady = recorded.filter(({ sampleRateHz }) => sampleRateHz > 0)
    const withGaps = steady.filter(hasGap)
    const stoppedEarly = steady.filter(
        ({ last }) => end - last > maxSecondsBetweenEnds
    )
    const backwards = recorded.filter(({ numBackwards }) => numBackwards > 0)

    const listed = (names: string[]) => names.map(nameOf).sort().join(', ')
    const namesOf = (streams: StreamTiming[]) =>
        listed(streams.map(({ name }) => name))

    const length = minutesAndSeconds(end - start)

    return {
        length,
        deviceNames: deviceNamesOf(recorded),
        summary: `${length}, ${counted(recorded.length, 'stream')}`,
        problems: [
            ...(withoutData.length > 0
                ? [
                      {
                          flag: 'No data',
                          detail: `No data from ${listed(withoutData)}.`,
                      },
                  ]
                : []),
            ...(withGaps.length > 0
                ? [
                      {
                          flag: 'Gaps',
                          detail: `Gaps in ${namesOf(withGaps)} (longest ${secondsText(largest(withGaps, ({ longestStep }) => longestStep))}).`,
                      },
                  ]
                : []),
            ...(stoppedEarly.length > 0
                ? [
                      {
                          flag: 'Stopped early',
                          detail: `${namesOf(stoppedEarly)} stopped early (${secondsText(largest(stoppedEarly, ({ last }) => end - last))} before the end).`,
                      },
                  ]
                : []),
            ...cutShort,
        ],
        notes:
            backwards.length > 0
                ? [
                      `Timestamps run backwards ${counted(totalBackwards(backwards), 'time')} in ${namesOf(backwards)} (up to ${(1000 * largest(backwards, ({ furthestBack }) => furthestBack)).toFixed(1)} ms).`,
                  ]
                : [],
    }
}

// Complete recordings had steps of at most 0.3 s, and streams that ended within
// 0.4 s of each other.
const minSecondsOfGap = 1
const maxSecondsBetweenEnds = 2

const streamFooterTag = 6

const numBytesByFormat: Record<string, number> = {
    float32: 4,
    double64: 8,
    int8: 1,
    int16: 2,
    int32: 4,
    int64: 8,
}

function numericStreamsIn(bytes: Uint8Array) {
    const streamsById = new Map<number, StreamTiming>()
    let numHeaders = 0
    let numFooters = 0
    let offset = numBytesOfMagic

    for (
        let chunk = chunkAt(offset, bytes);
        chunk;
        chunk = chunkAt(offset, bytes)
    ) {
        if (chunk.tag === streamHeaderTag) {
            numHeaders++
            const stream = streamFrom(chunk.content)

            if (stream) {
                streamsById.set(chunk.streamId!, stream)
            }
        } else if (chunk.tag === samplesTag) {
            const stream = streamsById.get(chunk.streamId!)

            if (stream) {
                readTimestamps(stream, chunk.content)
            }
        } else if (chunk.tag === streamFooterTag) {
            numFooters++
        }

        offset = chunk.end
    }

    return {
        streams: [...streamsById.values()],
        isCutShort: offset < bytes.length || numFooters < numHeaders,
    }
}

function streamFrom(header: Uint8Array): StreamTiming | undefined {
    const xml = new TextDecoder().decode(header)
    const textOf = (tag: string) =>
        xml.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1] ?? ''
    const numBytesPerValue = numBytesByFormat[textOf('channel_format')]

    return numBytesPerValue === undefined
        ? undefined
        : {
              name: nameIn(header),
              sourceId: textOf('source_id'),
              sampleRateHz: Number(textOf('nominal_srate')),
              numBytesPerSample:
                  Number(textOf('channel_count')) * numBytesPerValue,
              first: NaN,
              last: NaN,
              longestStep: 0,
              numBackwards: 0,
              furthestBack: 0,
          }
}

function readTimestamps(stream: StreamTiming, content: Uint8Array) {
    const view = new DataView(
        content.buffer,
        content.byteOffset,
        content.length
    )
    const numSamples = lengthAt(1, content[0], view)
    let offset = 1 + content[0]

    for (let i = 0; i < numSamples; i++) {
        const hasTimestamp = content[offset] === 8

        addTimestamp(
            stream,
            hasTimestamp
                ? view.getFloat64(offset + 1, true)
                : stream.last + 1 / stream.sampleRateHz
        )
        offset += (hasTimestamp ? 9 : 1) + stream.numBytesPerSample
    }
}

function addTimestamp(stream: StreamTiming, timestamp: number) {
    if (!hasData(stream)) {
        stream.first = timestamp
        stream.last = timestamp
        return
    }

    const step = timestamp - stream.last
    stream.last = timestamp
    stream.longestStep = Math.max(stream.longestStep, step)

    if (step < 0) {
        stream.numBackwards++
        stream.furthestBack = Math.max(stream.furthestBack, -step)
    }
}

function hasData({ first }: StreamTiming) {
    return !Number.isNaN(first)
}

function hasGap({ longestStep, sampleRateHz }: StreamTiming) {
    return longestStep >= Math.max(minSecondsOfGap, 2 / sampleRateHz)
}

function shortNamesOf(names: string[]) {
    const withoutIdentifier = (name: string) => name.replace(/ \([^)]*\)$/, '')
    const unique = [...new Set(names)]

    return (name: string) => {
        const short = withoutIdentifier(name)
        const numAlike = unique.filter(
            (other) => withoutIdentifier(other) === short
        ).length

        return numAlike > 1 ? name : short
    }
}

function largest(
    streams: StreamTiming[],
    valueOf: (stream: StreamTiming) => number
) {
    return Math.max(...streams.map(valueOf))
}

function totalBackwards(streams: StreamTiming[]) {
    return streams.reduce((total, { numBackwards }) => total + numBackwards, 0)
}

function counted(count: number, noun: string) {
    return `${count} ${noun}${count === 1 ? '' : 's'}`
}

function secondsText(seconds: number) {
    return `${seconds.toFixed(1)} s`
}

function minutesAndSeconds(seconds: number) {
    const whole = Math.round(seconds)
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export interface RecordingReport {
    summary: string
    length: string
    deviceNames: string[]
    problems: Problem[]
    notes: string[]
}

export interface Problem {
    flag: string
    detail: string
}

interface StreamTiming {
    name: string
    sourceId: string
    sampleRateHz: number
    numBytesPerSample: number
    first: number
    last: number
    longestStep: number
    numBackwards: number
    furthestBack: number
}
