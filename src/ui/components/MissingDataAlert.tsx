import React, { useEffect, useRef, useState } from 'react'

import displayNameOf from '../../functions/displayNameOf'
import { everySecond } from './RecordPathFields'
import { clock } from './StreamMonitor'

const MissingDataAlert: React.FC<MissingDataAlertProps> = ({ streams }) => {
    const streamsRef = useRef(streams)
    streamsRef.current = streams

    const [watch, setWatch] = useState<Watch>(() => watchFrom(clock(), streams))

    useEffect(
        () =>
            everySecond(() =>
                setWatch((previous) =>
                    watchContinued(previous, clock(), streamsRef.current)
                )
            ),
        []
    )

    const missing = streams.filter((stream) => isMissing(stream, watch))
    const unsaved = streams.filter((stream) => isUnsaved(stream, watch))

    if (missing.length === 0 && unsaved.length === 0) {
        return null
    }

    return (
        <div role="alert" className="missing-data-alert">
            {missing.length > 0 && (
                <p>
                    <strong>No data from {namesOf(missing, streams)}.</strong>{' '}
                    Check that it is on, nearby and charged. If data does not
                    return, click Stop, then Connect.
                </p>
            )}
            {unsaved.length > 0 && (
                <p>
                    <strong>
                        Not being saved: {namesOf(unsaved, streams)}.
                    </strong>{' '}
                    Click Stop, then Connect to start a new recording.
                </p>
            )}
        </div>
    )
}

export default MissingDataAlert

const maxMsBetweenData = 5_000
const maxMsBetweenTicks = 3_000

function watchFrom(nowMs: number, streams: WatchedStream[]): Watch {
    return watchContinued(
        { nowMs, startedAtMs: nowMs, arrivingSinceMsByPort: {} },
        nowMs,
        streams
    )
}

function watchContinued(
    previous: Watch,
    nowMs: number,
    streams: WatchedStream[]
): Watch {
    const wasSuspended = nowMs - previous.nowMs > maxMsBetweenTicks

    if (wasSuspended) {
        return watchFrom(nowMs, streams)
    }

    return {
        nowMs,
        startedAtMs: previous.startedAtMs,
        arrivingSinceMsByPort: Object.fromEntries(
            streams
                .filter(
                    ({ arrivedAtMs }) =>
                        arrivedAtMs !== undefined &&
                        nowMs - arrivedAtMs < maxMsBetweenData
                )
                .map(({ port }) => [
                    port,
                    previous.arrivingSinceMsByPort[port] ?? nowMs,
                ])
        ),
    }
}

function isMissing({ arrivedAtMs }: WatchedStream, watch: Watch) {
    const { nowMs, startedAtMs } = watch

    return nowMs - Math.max(arrivedAtMs ?? 0, startedAtMs) >= maxMsBetweenData
}

function isUnsaved(stream: WatchedStream, watch: Watch) {
    const arrivingSinceMs = watch.arrivingSinceMsByPort[stream.port]

    return (
        stream.isBeingRecorded === false &&
        arrivingSinceMs !== undefined &&
        watch.nowMs - arrivingSinceMs > stream.maxMsUntilSaved
    )
}

function namesOf(affected: WatchedStream[], all: WatchedStream[]) {
    const labels = [...new Set(affected.map(({ deviceLabel }) => deviceLabel))]

    return labels
        .map((label) => {
            const isOfDevice = (stream: WatchedStream) =>
                stream.deviceLabel === label
            const names = affected.filter(isOfDevice).map(({ name }) => name)
            const isWholeDevice = names.length === all.filter(isOfDevice).length

            return isWholeDevice
                ? displayNameOf(label)
                : `${displayNameOf(label)} (${names.join(', ')})`
        })
        .join(', ')
}

export interface MissingDataAlertProps {
    streams: WatchedStream[]
}

export interface WatchedStream {
    port: number
    deviceLabel: string
    name: string
    arrivedAtMs?: number
    maxMsUntilSaved: number
    isBeingRecorded?: boolean
}

interface Watch {
    nowMs: number
    startedAtMs: number
    arrivingSinceMsByPort: Record<number, number>
}
