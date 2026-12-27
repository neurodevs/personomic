export default function followRecordedStreams(): RecordedStreamsFollower {
    const nameByStreamId = new Map<number, string>()
    const lastWrittenAtMsByName = new Map<string, number>()
    let unread = new Uint8Array(0)
    let hasReadMagic = false

    const read = (bytes: Uint8Array, nowMs: number) => {
        unread = joined(unread, bytes)

        if (!hasReadMagic && unread.length >= numBytesOfMagic) {
            unread = unread.slice(numBytesOfMagic)
            hasReadMagic = true
        }

        let offset = 0

        while (hasReadMagic) {
            const chunk = chunkAt(offset, unread)

            if (!chunk) {
                break
            }

            if (chunk.tag === streamHeaderTag) {
                nameByStreamId.set(chunk.streamId!, nameIn(chunk.content))
            } else if (chunk.tag === samplesTag) {
                lastWrittenAtMsByName.set(
                    nameByStreamId.get(chunk.streamId!) ?? '',
                    nowMs
                )
            }

            offset = chunk.end
        }

        unread = unread.slice(offset)
    }

    const isBeingRecorded = (stream: SteadyStream, nowMs: number) => {
        const lastWrittenAtMs = lastWrittenAtMsByName.get(stream.name)

        return (
            lastWrittenAtMs !== undefined &&
            nowMs - lastWrittenAtMs <= maxMsUntilSaved(stream)
        )
    }

    return { read, isBeingRecorded }
}

// Samples reach the file only once the recorder's buffer fills up, which takes a
// slow stream longer when it is the only one.
export function maxMsUntilSaved(stream: SteadyStream) {
    const { sampleRateHz, channelNames } = stream
    const numBytesPerSample =
        minBytesPerTimestamp + channelNames.length * numBytesPerValue

    return (
        maxMsUnsaved +
        (1000 * numBytesInFileBuffer) / (sampleRateHz * numBytesPerSample)
    )
}

const maxMsUnsaved = 5_000
const numBytesInFileBuffer = 4096
const minBytesPerTimestamp = 5
const numBytesPerValue = 4

export const numBytesOfMagic = 4
export const streamHeaderTag = 2
export const samplesTag = 3
const numBytesOfTag = 2
const numBytesOfStreamId = 4

function joined(first: Uint8Array, second: Uint8Array) {
    const both = new Uint8Array(first.length + second.length)
    both.set(first)
    both.set(second, first.length)

    return both
}

export function chunkAt(offset: number, bytes: Uint8Array) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
    const numBytesOfLength = bytes[offset]
    const start = offset + 1 + numBytesOfLength

    if (numBytesOfLength === undefined || start > bytes.length) {
        return undefined
    }

    const end = start + lengthAt(offset + 1, numBytesOfLength, view)

    if (end > bytes.length) {
        return undefined
    }

    const tag = view.getUint16(start, true)
    const hasStreamId = tag === streamHeaderTag || tag === samplesTag
    const contentStart = start + numBytesOfTag

    return {
        tag,
        streamId: hasStreamId ? view.getUint32(contentStart, true) : undefined,
        content: bytes.subarray(
            contentStart + (hasStreamId ? numBytesOfStreamId : 0),
            end
        ),
        end,
    }
}

export function lengthAt(offset: number, numBytes: number, view: DataView) {
    if (numBytes === 1) {
        return view.getUint8(offset)
    }

    return numBytes === 4
        ? view.getUint32(offset, true)
        : Number(view.getBigUint64(offset, true))
}

export function nameIn(header: Uint8Array) {
    const xml = new TextDecoder().decode(header)
    const name = xml.match(/<name>([^<]*)<\/name>/)?.[1] ?? ''

    return name
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&')
}

export interface RecordedStreamsFollower {
    read(bytes: Uint8Array, nowMs: number): void
    isBeingRecorded(stream: SteadyStream, nowMs: number): boolean
}

export interface SteadyStream {
    name: string
    sampleRateHz: number
    channelNames: readonly string[]
}
