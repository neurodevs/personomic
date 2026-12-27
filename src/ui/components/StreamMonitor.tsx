import React, { useEffect, useMemo, useRef, useState } from 'react'

import { maxMsUntilSaved } from '../../functions/followRecordedStreams'
import {
    DescElement,
    RecordedStream,
    Recording,
} from '../../functions/readXdfRecording'
import { PeakSearch } from '../peakFinding/peakFinders'
import ContactCheck, { ContactReading, contactReadingsOf } from './ContactCheck'
import DevicePanel from './DevicePanel'
import ExpandControls, { useExpandLevels } from './ExpandControls'
import { DeviceIdentifier, ScannedIdentifier } from './IdentifierInput'
import MissingDataAlert from './MissingDataAlert'
import RawXdf from './RawXdf'
import WindowPicker from './WindowPicker'
import XdfDescription, { DescribedStream } from './XdfDescription'
import StreamPlot, {
    BandPowerOptions,
    createPeakFinder,
    Downsampling,
    PeakDetectionOptions,
    YLimits,
} from './StreamPlot'

export type { DeviceIdentifier } from './IdentifierInput'

export const streamColors = [
    '#3987e5',
    '#d95926',
    '#199e70',
    '#c98500',
    '#d55181',
    '#008300',
    '#9085e9',
    '#e66767',
] as const

export const endedPlaybackColor = '#5f6878'
export const endedSessionColor = '#e5484d'

export interface StreamMonitorProps {
    deviceNames: string[]
    deviceStatusPort: number
    recording?: Recording
    playbackSpeed?: number
    playbackSeek?: PlaybackSeek
    isPlaybackPaused?: boolean
    isPlaybackLooping?: boolean
    onPlaybackEnd?: () => void
    onPlaybackProgress?: (progress: PlaybackProgress) => void
    onPlaybackSeek?: (seconds: number) => void
    streamOptions?: Record<string, StreamOptions>
    windowSeconds?: number
    windowSecondsByDevice?: Record<string, number>
    downsampling?: Downsampling
    isBeforeConnect?: boolean
    isConnecting?: boolean
    isEnding?: boolean
    isRecording?: boolean
    xdfHeader?: DescElement[]
    identifiers?: Record<string, DeviceIdentifier>
    reportedIdentifiers?: Record<string, string>
    onIdentifierReported?: (key: string, identifier: string) => void
    rememberedIdentifiers?: Record<string, readonly string[]>
    scannedIdentifiers?: Record<string, readonly ScannedIdentifier[]>
    takenIdentifiers?: Record<string, readonly string[]>
    scanningDeviceNames?: readonly string[]
    onForgetIdentifier?: (name: string, identifier: string) => void
    onIdentifierChange?: (name: string, value: string) => void
    nicknames?: Record<string, string>
    onNicknameChange?: (name: string, value: string) => void
    disabledStreams?: Record<string, readonly string[]>
    onDisabledStreamsChange?: (name: string, streams: string[]) => void
    exgTypes?: Record<string, string>
    onExgTypeChange?: (name: string, exgType: string) => void
    onRemoveDevice?: (name: string) => void
    onBegin?: () => void
}

const StreamMonitor: React.FC<StreamMonitorProps> = (
    props: StreamMonitorProps
) => {
    const {
        deviceNames,
        deviceStatusPort,
        recording: recording,
        playbackSpeed = 1,
        playbackSeek,
        isPlaybackPaused = false,
        isPlaybackLooping = false,
        onPlaybackEnd,
        onPlaybackProgress,
        onPlaybackSeek,
        streamOptions = {},
        windowSeconds = 10,
        windowSecondsByDevice = {},
        downsampling,
        onRemoveDevice,
        isBeforeConnect = false,
        isConnecting = false,
        isEnding = false,
        isRecording = false,
        xdfHeader,
        identifiers = {},
        reportedIdentifiers = {},
        onIdentifierReported,
        rememberedIdentifiers = {},
        scannedIdentifiers = {},
        takenIdentifiers = {},
        scanningDeviceNames = [],
        onForgetIdentifier,
        onIdentifierChange,
        nicknames = {},
        onNicknameChange,
        disabledStreams = {},
        onDisabledStreamsChange,
        exgTypes = {},
        onExgTypeChange,
        onBegin,
    } = props

    const [dataByPort, setDataByPort] = useState<Record<number, ShownData>>({})
    const [arrivalsByPort, setArrivalsByPort] = useState<
        Record<number, LatestArrival>
    >({})
    const [arrivalsAtLossByKey, setArrivalsAtLossByKey] = useState<
        Record<string, ArrivalsAtLoss>
    >({})
    const [nowMs, setNowMs] = useState(0)
    const [isPlaybackFinished, setIsPlaybackFinished] = useState(false)
    const [chosenWindowSecondsByPort, setChosenWindowSecondsByPort] = useState<
        Record<number, number>
    >({})
    const [chosenWindowSecondsForAll, setChosenWindowSecondsForAll] =
        useState<number>()
    const [gatewayDevices, setGatewayDevices] = useState<GatewayDevice[]>([])
    const [isRawXdfOpen, setIsRawXdfOpen] = useState(false)
    const [isGatewayConnected, setIsGatewayConnected] = useState(false)
    const [runOutDevices, setRunOutDevices] = useState<boolean[]>([])
    const [markedTimestamp, setMarkedTimestamp] = useState<number>()
    const marksTime = recording !== undefined && isPlaybackPaused

    useEffect(() => {
        if (!marksTime) {
            setMarkedTimestamp(undefined)
        }
    }, [marksTime])

    const recordingSpan = useMemo(
        () => recording && recordingSpanOf(recording),
        [recording]
    )
    const sessionStartTimestamp = recordingSpan?.start

    const seekToShowUpTo = (rightEdgeTimestamp: number) => {
        const { start, end } = recordingSpan!
        const clamped = Math.min(Math.max(rightEdgeTimestamp, start), end)

        onPlaybackSeek?.(clamped - start)
    }

    const reportedDevices = recording
        ? gatewayDevicesPlaying(recording, runOutDevices)
        : gatewayDevices
    const isReportingDevices = isGatewayConnected || recording !== undefined

    const deviceKeys = deviceKeysFor(deviceNames)
    const devices = deviceNames.map((name, index) =>
        deviceFor(
            {
                key: deviceKeys[index],
                name,
                label: deviceLabelFor(index, deviceNames),
            },
            reportedDevices,
            streamOptions
        )
    )
    const streams = devices.flatMap((device) => device.streams)
    const streamNames = [...new Set(streams.map((stream) => stream.name))]

    const cardLevels = cardLevelsOf(devices)
    const { controls: cardControls, toggleOf: cardToggleOf } = useExpandLevels(
        cardLevels,
        { startsOpen: true }
    )

    const windowSecondsByPort: Record<number, number> = Object.fromEntries(
        devices.flatMap((device) =>
            device.streams.map((stream) => [
                stream.wssPort,
                chosenWindowSecondsByPort[stream.wssPort] ??
                    chosenWindowSecondsForAll ??
                    windowSecondsByDevice[device.name] ??
                    windowSeconds,
            ])
        )
    )

    const windowSecondsByPortRef = useRef(windowSecondsByPort)
    windowSecondsByPortRef.current = windowSecondsByPort

    const sessionByPortRef = useRef<Record<number, Session>>({})

    const playbackSpeedRef = useRef(playbackSpeed)
    playbackSpeedRef.current = playbackSpeed

    const isPlaybackPausedRef = useRef(isPlaybackPaused)
    isPlaybackPausedRef.current = isPlaybackPaused

    const isPlaybackLoopingRef = useRef(isPlaybackLooping)
    isPlaybackLoopingRef.current = isPlaybackLooping

    const playbackSeekRef = useRef(playbackSeek)
    playbackSeekRef.current = playbackSeek

    const isEndingRef = useRef(isEnding)
    isEndingRef.current = isEnding

    const scheduleFrameRef = useRef<() => void>(undefined)

    const onPlaybackEndRef = useRef(onPlaybackEnd)
    onPlaybackEndRef.current = onPlaybackEnd

    const onPlaybackProgressRef = useRef(onPlaybackProgress)
    onPlaybackProgressRef.current = onPlaybackProgress

    const retainedSecondsFor = (port: number, windowSeconds: number) => {
        const stream = streams.find((stream) => stream.wssPort === port)

        return Math.max(
            windowSeconds,
            stream?.detectPeaks?.heartRateWindowSeconds ?? 0,
            stream?.bandPowers?.windowSeconds ?? 0
        )
    }

    const chooseWindowSeconds = (port: number, seconds: number) => {
        setChosenWindowSecondsByPort((previous) => ({
            ...previous,
            [port]: seconds,
        }))

        showLatestSecondsOf([port], seconds)
    }

    const chooseWindowSecondsForAll = (seconds: number) => {
        setChosenWindowSecondsByPort({})
        setChosenWindowSecondsForAll(seconds)

        showLatestSecondsOf(
            streams.map((stream) => stream.wssPort),
            seconds
        )
    }

    const showLatestSecondsOf = (ports: number[], seconds: number) => {
        setDataByPort((previous) => {
            const next = { ...previous }

            for (const port of ports) {
                const session = sessionByPortRef.current[port]

                if (session) {
                    next[port] = latestSecondsOf(
                        session,
                        retainedSecondsFor(port, seconds)
                    )
                }
            }

            return next
        })
    }

    const beginWithFreshGraphs = () => {
        sessionByPortRef.current = {}
        setDataByPort({})
        onBegin?.()
    }

    const wssPorts = streams.map((stream) => stream.wssPort).join(',')

    const [knownPeaks, setKnownPeaks] = useState<KnownPeaks>()

    const knownPeakTimestampsByPort =
        knownPeaks && knownPeaks.recording === recording
            ? knownPeaks.timestampsByPort
            : {}

    useEffect(() => {
        if (!recording) {
            return undefined
        }

        let isOutdated = false

        findPeaksOfWholeRecording(recording, streams, (port, timestamps) => {
            if (!isOutdated) {
                setKnownPeaks((previous) =>
                    withKnownPeaks(previous, recording, port, timestamps)
                )
            }
        })

        return () => {
            isOutdated = true
        }
    }, [recording, wssPorts])

    useEffect(() => {
        let pendingByPort: Record<number, StreamData[]> = {}
        const latestArrivalByPort: Record<number, LatestArrival> = {}
        let isFrameScheduled = false
        let isClosed = false
        let shownRunOutDevices: boolean[] = []
        let hasPlaybackEnded = false
        let reportedElapsedSeconds: number | undefined
        let appliedSeek = playbackSeekRef.current

        const retainedSecondsOfPort = (port: number) =>
            retainedSecondsFor(port, windowSecondsFor(port))

        const playback =
            recording &&
            playbackOf(recording, clock(), () => isPlaybackLoopingRef.current)

        const scheduleNextFrame = () => {
            if (!isFrameScheduled) {
                isFrameScheduled = true
                scheduleFrame(renderFrame)
            }
        }

        const renderFrame = () => {
            isFrameScheduled = false

            if (isClosed) {
                return
            }

            const frameMs = playback
                ? playback.pacedClockAt(clock(), currentPlaybackSpeed())
                : clock()

            if (playback && playbackSeekRef.current !== appliedSeek) {
                seekInPlace(playback, frameMs)
            }

            if (playback) {
                clearShownDataOf(
                    playback.startNewLoopIfDue(frameMs, showsAllDataOf)
                )
            }

            const batches = playback?.takeSamplesDueBy(frameMs) ?? pendingByPort
            pendingByPort = {}

            recordLatestArrivals(batches, frameMs)
            renderBatches(batches)
            setNowMs(frameMs)

            if (
                playback
                    ? playback.isUnfinished()
                    : isAnyDataStillOnScreen(frameMs)
            ) {
                scheduleNextFrame()
            }

            if (playback) {
                showDevicesThatRanOut(playback.runOutDevices())
                reportProgressEachWholeSecond(playback.progressAt(frameMs))
            }

            if (playback && !playback.isUnfinished() && !hasPlaybackEnded) {
                hasPlaybackEnded = true
                setIsPlaybackFinished(true)
                onPlaybackEndRef.current?.()
            }
        }

        const seekInPlace = (playback: Playback, frameMs: number) => {
            appliedSeek = playbackSeekRef.current

            playback.seekTo(appliedSeek?.seconds ?? 0, retainedSecondsOfPort)
            clearShownData()
            hasPlaybackEnded = false
            setIsPlaybackFinished(false)
            reportedElapsedSeconds = playback.progressAt(frameMs).elapsedSeconds
        }

        const clearShownDataOf = (ports: number[]) => {
            if (ports.length === 0) {
                return
            }

            for (const port of ports) {
                delete sessionByPortRef.current[port]
                delete latestArrivalByPort[port]
            }

            setDataByPort((previous) =>
                Object.fromEntries(
                    Object.entries(previous).filter(
                        ([port]) => !ports.includes(Number(port))
                    )
                )
            )
            setArrivalsByPort({ ...latestArrivalByPort })
        }

        const clearShownData = () => {
            sessionByPortRef.current = {}

            for (const port of Object.keys(latestArrivalByPort)) {
                delete latestArrivalByPort[Number(port)]
            }

            setDataByPort({})
            setArrivalsByPort({})
        }

        const currentPlaybackSpeed = () =>
            isPlaybackPausedRef.current ? 0 : playbackSpeedRef.current

        const reportProgressEachWholeSecond = (progress: PlaybackProgress) => {
            if (progress.elapsedSeconds !== reportedElapsedSeconds) {
                reportedElapsedSeconds = progress.elapsedSeconds
                onPlaybackProgressRef.current?.(progress)
            }
        }

        const showDevicesThatRanOut = (runOut: boolean[]) => {
            const shown = isPlaybackPausedRef.current
                ? withoutNewlyRunOut(runOut)
                : runOut

            const hasChanged = shown.some(
                (hasRunOut, index) =>
                    hasRunOut !== (shownRunOutDevices[index] ?? false)
            )

            if (hasChanged) {
                shownRunOutDevices = shown
                setRunOutDevices(shown)
            }
        }

        const withoutNewlyRunOut = (runOut: boolean[]) =>
            runOut.map(
                (hasRunOut, index) =>
                    hasRunOut && (shownRunOutDevices[index] ?? false)
            )

        const recordLatestArrivals = (
            batches: Record<number, StreamData[]>,
            frameMs: number
        ) => {
            let hasNewArrivals = false

            for (const [port, pending] of Object.entries(batches)) {
                const timestamps = pending.flatMap((data) => data.timestamps)

                if (timestamps.length > 0) {
                    latestArrivalByPort[Number(port)] = {
                        timestamp: timestamps[timestamps.length - 1],
                        arrivedAtMs: frameMs,
                    }
                    hasNewArrivals = true
                }
            }

            if (hasNewArrivals) {
                setArrivalsByPort({ ...latestArrivalByPort })
            }
        }

        const windowSecondsFor = (port: number) =>
            windowSecondsByPortRef.current[port] ?? windowSeconds

        const showsAllDataOf = (port: number) =>
            !Number.isFinite(windowSecondsFor(port))

        const isAnyDataStillOnScreen = (frameMs: number) =>
            Object.entries(latestArrivalByPort).some(
                ([port, arrival]) =>
                    frameMs - arrival.arrivedAtMs <=
                    windowSecondsFor(Number(port)) * 1000
            )

        const renderBatches = (batches: Record<number, StreamData[]>) => {
            if (Object.keys(batches).length === 0) {
                return
            }

            const sessionByPort = sessionByPortRef.current

            for (const [port, pending] of Object.entries(batches)) {
                for (const data of pending) {
                    sessionByPort[Number(port)] = appendToSession(
                        sessionByPort[Number(port)],
                        data
                    )
                }
            }

            setDataByPort((previous) => {
                const next = { ...previous }

                for (const port of Object.keys(batches).map(Number)) {
                    const session = sessionByPortRef.current[port]

                    if (session) {
                        next[port] = latestSecondsOf(
                            session,
                            retainedSecondsFor(port, windowSecondsFor(port))
                        )
                    }
                }

                return next
            })
        }

        const socketsByPort: Record<number, WebSocket> = {}
        const disconnected = new Set<BiosignalStream>()
        let numFailedRetries = 0
        let retryTimerId: unknown

        const scheduleRetry = () => {
            if (isClosed || retryTimerId !== undefined) {
                return
            }

            retryTimerId = retryTimer.set(
                retryDisconnectedTogether,
                retryDelayMsAfter(numFailedRetries)
            )
        }

        const retryDisconnectedTogether = async () => {
            retryTimerId = undefined

            const streamsToRetry = [...disconnected]
            disconnected.clear()

            const results = await Promise.all(
                streamsToRetry.map((stream) => connect(stream, true))
            )

            if (!results.some((isOpen) => isOpen)) {
                numFailedRetries++
            }

            if (disconnected.size > 0) {
                scheduleRetry()
            }
        }

        const connect = (stream: BiosignalStream, isRetry = false) =>
            new Promise<boolean>((resolve) => {
                const socket = new WebSocketComponent(
                    `ws://localhost:${stream.wssPort}`
                )

                socketsByPort[stream.wssPort] = socket
                let wasOpen = false

                socket.onopen = () => {
                    wasOpen = true
                    numFailedRetries = 0
                    resolve(true)
                }

                socket.onclose = () => {
                    if (isClosed) {
                        return
                    }

                    disconnected.add(stream)
                    resolve(false)

                    if (wasOpen || !isRetry) {
                        scheduleRetry()
                    }
                }

                socket.onmessage = (event) => {
                    const { samples, timestamps } = JSON.parse(event.data)

                    pendingByPort[stream.wssPort] ??= []
                    pendingByPort[stream.wssPort].push({ samples, timestamps })

                    scheduleNextFrame()
                }
            })

        if (playback) {
            playback.seekTo(appliedSeek?.seconds ?? 0, retainedSecondsOfPort)
            scheduleFrameRef.current = scheduleNextFrame
            scheduleNextFrame()
        } else {
            streams.forEach((stream) => void connect(stream))
        }

        return () => {
            isClosed = true
            scheduleFrameRef.current = undefined
            if (retryTimerId !== undefined) {
                retryTimer.clear(retryTimerId)
            }

            Object.values(socketsByPort).forEach((socket) => socket.close())
        }
    }, [wssPorts, recording])

    useEffect(() => {
        scheduleFrameRef.current?.()
    }, [playbackSeek])

    useEffect(() => {
        if (recording) {
            return undefined
        }

        let socket: WebSocket
        let retryTimerId: unknown
        let isClosed = false

        const connect = () => {
            retryTimerId = undefined
            socket = new WebSocketComponent(
                `ws://localhost:${deviceStatusPort}`
            )

            socket.onmessage = (event) => {
                if (isEndingRef.current) {
                    return
                }

                setGatewayDevices(JSON.parse(event.data).devices)
                setIsGatewayConnected(true)
            }

            socket.onclose = () => {
                if (isClosed) {
                    return
                }

                setIsGatewayConnected(false)
                retryTimerId = retryTimer.set(connect, deviceStatusRetryDelayMs)
            }
        }

        connect()

        return () => {
            isClosed = true
            if (retryTimerId !== undefined) {
                retryTimer.clear(retryTimerId)
            }

            socket.close()
        }
    }, [deviceStatusPort, isConnecting, recording])

    const sharedNowTimestamp = sharedNowTimestampFor(arrivalsByPort, nowMs)

    const reportedStatusByKey = Object.fromEntries(
        devices.map((device) => [
            device.key,
            statusWhile(
                isConnecting,
                isReportingDevices && !isEnding
                    ? deviceStatusFor(device, reportedDevices)
                    : 'disconnected'
            ),
        ])
    )

    useEffect(() => {
        setArrivalsAtLossByKey((previous) => {
            const next = arrivalsAtLossFor(
                devices,
                reportedStatusByKey,
                arrivalsByPort,
                previous
            )
            return haveSameKeys(previous, next) ? previous : next
        })
    }, [gatewayDevices, arrivalsByPort])

    const liveIdentifiers = isGatewayConnected
        ? identifiersReportedBy(devices, gatewayDevices)
        : {}

    useEffect(() => {
        for (const [key, identifier] of Object.entries(liveIdentifiers)) {
            onIdentifierReported?.(key, identifier)
        }
    }, [gatewayDevices, isGatewayConnected])

    const isArrivingOn = (port: number) =>
        arrivalsByPort[port] !== undefined &&
        nowMs - arrivalsByPort[port].arrivedAtMs <= maxMsBetweenArrivals

    const contactByKey = Object.fromEntries(
        devices.map((device) => [
            device.key,
            onBegin
                ? device.streams
                      .filter(({ name }) => name === 'EEG')
                      .flatMap((stream) =>
                          contactReadingsOf({
                              deviceName: device.name,
                              channelNames: stream.channelNames ?? [],
                              sampleRateHz: stream.sampleRateHz ?? 0,
                              isArriving: isArrivingOn(stream.wssPort),
                              ...dataByPort[stream.wssPort],
                          })
                      )
                : [],
        ])
    )
    const contactReadings = Object.values(contactByKey).flat()
    const isCheckingContact = contactReadings.length > 0
    const isSessionRunning = !recording && !isBeforeConnect && !isConnecting
    const steadyStreams = isSessionRunning
        ? devices.flatMap(({ label, streams }) =>
              streams
                  .filter(({ sampleRateHz }) => sampleRateHz)
                  .map(({ name, wssPort, isBeingRecorded, ...stream }) => ({
                      port: wssPort,
                      deviceLabel: label,
                      name,
                      arrivedAtMs: arrivalsByPort[wssPort]?.arrivedAtMs,
                      maxMsUntilSaved: maxMsUntilSaved({
                          name,
                          sampleRateHz: stream.sampleRateHz!,
                          channelNames: stream.channelNames ?? [],
                      }),
                      isBeingRecorded,
                  }))
          )
        : []
    const isContactGood = contactReadings.every(({ level }) => level === 'good')

    return (
        <div
            className={`stream-monitor${isEnding ? ' stream-monitor--ending' : ''}`}
            data-testid="stream-monitor"
        >
            {steadyStreams.length > 0 && (
                <MissingDataAlert streams={steadyStreams} />
            )}
            {isCheckingContact && (
                <div
                    role="group"
                    aria-label="Sensor check"
                    className="stream-monitor__check"
                >
                    <span>
                        {isConnecting
                            ? 'Connecting…'
                            : isEnding
                              ? 'Stopped.'
                              : contactAdviceFor(contactReadings)}
                    </span>
                    <button
                        type="button"
                        className="connect-devices__button"
                        disabled={isConnecting || isEnding}
                        onClick={beginWithFreshGraphs}
                    >
                        {isContactGood ? 'Begin' : 'Begin anyway'}
                    </button>
                </div>
            )}
            {devices.length > 0 && !isBeforeConnect && !isCheckingContact && (
                <div className="stream-monitor__controls">
                    {cardLevels.length > 0 && (
                        <div
                            role="group"
                            aria-label="All cards"
                            className="stream-monitor__card-controls"
                        >
                            <ExpandControls {...cardControls} />
                        </div>
                    )}
                    <div className="stream-monitor__header">
                        All graphs ·{' '}
                        <WindowPicker
                            seconds={windowSecondsSharedBy(
                                windowSecondsByPort,
                                chosenWindowSecondsForAll ?? windowSeconds
                            )}
                            onChange={chooseWindowSecondsForAll}
                            title="Change time window of all graphs"
                        />
                    </div>
                </div>
            )}
            {(recording !== undefined || isRecording) && (
                <XdfDescription
                    header={recording?.header ?? xdfHeader}
                    devices={devices.map(({ label, describedStreams }) => ({
                        label,
                        streams: describedStreams,
                    }))}
                />
            )}
            {recording?.chunks && (
                <div className="raw-xdf-panel">
                    <button
                        type="button"
                        className="xdf-description__toggle"
                        aria-expanded={isRawXdfOpen}
                        onClick={() => setIsRawXdfOpen(!isRawXdfOpen)}
                    >
                        Raw XDF
                    </button>
                    {isRawXdfOpen && (
                        <div className="raw-xdf-panel__card">
                            <RawXdf chunks={recording.chunks} />
                        </div>
                    )}
                </div>
            )}
            {devices.map((device) => {
                const status = statusAfterReconnect(
                    reportedStatusByKey[device.key]!,
                    device,
                    arrivalsByPort,
                    arrivalsAtLossByKey[device.key]
                )

                return (
                    <DevicePanel
                        key={device.key}
                        device={device}
                        status={status}
                        onRemove={onRemoveDevice}
                        identifier={identifierShownFor(
                            identifiers[device.key],
                            liveIdentifiers[device.key] ??
                                reportedIdentifiers[device.key]
                        )}
                        rememberedIdentifiers={rememberedIdentifiers}
                        scannedIdentifiers={scannedIdentifiers[device.name]}
                        takenIdentifiers={takenIdentifiers[device.key]}
                        isScanning={scanningDeviceNames.includes(device.name)}
                        onForgetIdentifier={onForgetIdentifier}
                        onIdentifierChange={onIdentifierChange}
                        nickname={nicknames[device.key] ?? ''}
                        onNicknameChange={onNicknameChange}
                        disabledStreams={disabledStreams[device.key]}
                        onDisabledStreamsChange={onDisabledStreamsChange}
                        exgType={exgTypes[device.key]}
                        onExgTypeChange={onExgTypeChange}
                        toggle={cardToggleOf(deviceCardKeyOf(device))}
                    >
                        {contactByKey[device.key].length > 0 ? (
                            <ContactCheck readings={contactByKey[device.key]} />
                        ) : (
                            quickestFirst(device.streams).map((stream) => (
                                <StreamPlotComponent
                                    key={stream.name}
                                    {...stream}
                                    knownPeakTimestamps={
                                        isPlaybackLooping
                                            ? undefined
                                            : knownPeakTimestampsByPort[
                                                  stream.wssPort
                                              ]
                                    }
                                    downsampling={
                                        stream.downsampling ?? downsampling
                                    }
                                    color={
                                        isEnding
                                            ? endedSessionColor
                                            : isPlaybackFinished
                                              ? endedPlaybackColor
                                              : streamColors[
                                                    streamNames.indexOf(
                                                        stream.name
                                                    )
                                                ]
                                    }
                                    {...dataByPort[stream.wssPort]}
                                    windowSeconds={
                                        windowSecondsByPort[stream.wssPort]
                                    }
                                    onWindowSecondsChange={(seconds) =>
                                        chooseWindowSeconds(
                                            stream.wssPort,
                                            seconds
                                        )
                                    }
                                    nowTimestamp={sharedNowTimestamp}
                                    markedTimestamp={
                                        marksTime ? markedTimestamp : undefined
                                    }
                                    onMarkTimestamp={
                                        marksTime
                                            ? setMarkedTimestamp
                                            : undefined
                                    }
                                    onScrubTo={
                                        marksTime ? seekToShowUpTo : undefined
                                    }
                                    sessionStartTimestamp={
                                        sessionStartTimestamp
                                    }
                                    toggle={cardToggleOf(
                                        streamCardKeyOf(device, stream)
                                    )}
                                />
                            ))
                        )}
                    </DevicePanel>
                )
            })}
        </div>
    )
}

export default StreamMonitor

function cardLevelsOf(devices: BiosignalDevice[]) {
    const withStreams = devices.filter(({ streams }) => streams.length > 0)

    return withStreams.length === 0
        ? []
        : [
              withStreams.map(deviceCardKeyOf),
              withStreams.flatMap((device) =>
                  device.streams.map((stream) =>
                      streamCardKeyOf(device, stream)
                  )
              ),
          ]
}

function deviceCardKeyOf({ key }: { key: string }) {
    return encodeURIComponent(key)
}

function streamCardKeyOf(device: { key: string }, stream: { name: string }) {
    return `${deviceCardKeyOf(device)}/${encodeURIComponent(stream.name)}`
}

function windowSecondsSharedBy(
    windowSecondsByPort: Record<number, number>,
    windowSecondsWithoutStreams: number
) {
    const distinct = [...new Set(Object.values(windowSecondsByPort))]

    if (distinct.length === 0) {
        return windowSecondsWithoutStreams
    }

    return distinct.length === 1 ? distinct[0] : undefined
}

function quickestFirst<Stream extends { sampleRateHz?: number }>(
    streams: Stream[]
) {
    return [...streams].sort(
        (a, b) => (b.sampleRateHz ?? 0) - (a.sampleRateHz ?? 0)
    )
}

function sharedNowTimestampFor(
    arrivalsByPort: Record<number, LatestArrival>,
    nowMs: number
) {
    const estimates = Object.values(arrivalsByPort).map(
        (arrival) => arrival.timestamp + (nowMs - arrival.arrivedAtMs) / 1000
    )

    return estimates.length > 0 ? Math.max(...estimates) : undefined
}

function contactAdviceFor(readings: ContactReading[]) {
    if (readings.some(({ level }) => level === 'waiting')) {
        return 'Waiting for data. If none arrives within 5 seconds, click Stop, then Connect.'
    }

    return readings.every(({ level }) => level === 'good')
        ? 'All sensors have good contact.'
        : 'Adjust the headband until every light is green.'
}

const deviceStatusRetryDelayMs = 1000
const maxMsBetweenArrivals = 2000

function retryDelayMsAfter(numFailedRetries: number) {
    return numFailedRetries < 10 ? 1000 : 10000
}

function appendToSession(
    session: Session | undefined,
    data: StreamData
): Session {
    const numNew = data.timestamps.length

    if (numNew === 0) {
        return session ?? emptySessionOf(0)
    }

    const channelCount = data.samples.length / numNew
    const continued =
        session?.channelCount === channelCount
            ? session
            : emptySessionOf(channelCount)

    const { numSamples } = continued
    makeRoomIn(continued, numSamples + numNew)

    continued.samples.set(data.samples, numSamples * channelCount)
    continued.timestamps.set(data.timestamps, numSamples)
    continued.numSamples = numSamples + numNew

    return continued
}

function emptySessionOf(channelCount: number): Session {
    return {
        samples: new Float32Array(0),
        timestamps: new Float64Array(0),
        numSamples: 0,
        channelCount,
    }
}

function makeRoomIn(session: Session, numSamples: number) {
    const capacity = session.timestamps.length

    if (numSamples <= capacity) {
        return
    }

    const grown = Math.max(
        numSamples,
        Math.ceil(sessionGrowthFactor * capacity),
        minSessionCapacity
    )
    const { samples, timestamps, channelCount } = session

    session.samples = new Float32Array(grown * channelCount)
    session.samples.set(samples.subarray(0, session.numSamples * channelCount))

    session.timestamps = new Float64Array(grown)
    session.timestamps.set(timestamps.subarray(0, session.numSamples))
}

const minSessionCapacity = 1024
const sessionGrowthFactor = 1.5

function latestSecondsOf(session: Session, seconds: number): ShownData {
    const { samples, timestamps, numSamples, channelCount } = session
    const cutoff = timestamps[numSamples - 1] - seconds

    let firstKept = 0
    let end = numSamples

    while (firstKept < end) {
        const middle = (firstKept + end) >> 1

        if (timestamps[middle] >= cutoff) {
            end = middle
        } else {
            firstKept = middle + 1
        }
    }

    return {
        samples: samples.subarray(
            firstKept * channelCount,
            numSamples * channelCount
        ),
        timestamps: timestamps.subarray(firstKept, numSamples),
    }
}

interface Session {
    samples: Float32Array
    timestamps: Float64Array
    numSamples: number
    channelCount: number
}

interface ShownData {
    samples: Float32Array
    timestamps: Float64Array
}

interface LatestArrival {
    timestamp: number
    arrivedAtMs: number
}

export interface StreamData {
    samples: number[]
    timestamps: number[]
}

// Test doubles

export let WebSocketComponent = WebSocket

export function setWebSocketComponent(component: typeof WebSocket) {
    WebSocketComponent = component
}

export let scheduleFrame = (callback: () => void) => {
    requestAnimationFrame(callback)
}

export function setFrameScheduler(scheduler: typeof scheduleFrame) {
    scheduleFrame = scheduler
}

export let clock = () => performance.now()

export function setClock(nextClock: typeof clock) {
    clock = nextClock
}

export let retryTimer: RetryTimer = {
    set: (callback, delayMs) => setTimeout(callback, delayMs),
    clear: (id) => clearTimeout(id),
}

export function setRetryTimer(timer: RetryTimer) {
    retryTimer = timer
}

export interface RetryTimer {
    set(callback: () => void, delayMs: number): unknown
    clear(id: any): void
}

export let StreamPlotComponent = StreamPlot

export function setStreamPlotComponent(component: typeof StreamPlot) {
    StreamPlotComponent = component
}

function deviceFor(
    shown: ShownDevice,
    gatewayDevices: GatewayDevice[],
    streamOptions: Record<string, StreamOptions>
): BiosignalDevice {
    const gatewayStreams = gatewayDeviceFor(shown, gatewayDevices)?.streams

    return {
        ...shown,
        streams: (gatewayStreams ?? []).map((stream) =>
            streamFor(stream, streamOptions[stream.type])
        ),
        describedStreams: quickestFirst(gatewayStreams ?? []).map(
            ({ type, desc }) => ({
                name: type,
                desc,
            })
        ),
    }
}

function streamFor(
    stream: GatewayStream,
    options: StreamOptions = {}
): BiosignalStream {
    const { type, listenPort, channelNames, sampleRateHz } = stream
    const { detectPeaks, bandPowers, downsampling, yLimits, units } = options

    return {
        name: type,
        wssPort: listenPort,
        sampleRateHz,
        channelNames: channelNames.map((channel) =>
            withoutTypePrefix(channel, type)
        ),
        detectPeaks: detectPeaks && {
            ...detectPeaks,
            sampleRate: sampleRateHz,
        },
        bandPowers: bandPowers && {
            ...bandPowers,
            sampleRate: sampleRateHz,
        },
        downsampling,
        yLimits,
        units,
        channelUnits: channelUnitsIn(stream.desc),
        isBeingRecorded: stream.isBeingRecorded,
    }
}

function channelUnitsIn(desc: DescElement[] = []) {
    const channels = desc.find(({ name }) => name === 'channels')?.children

    return channels?.map(
        (channel) =>
            channel.children?.find(({ name }) => name === 'unit')?.value ?? ''
    )
}

function withoutTypePrefix(channel: string, type: string) {
    const prefix = `${type}_`
    return channel.startsWith(prefix) ? channel.slice(prefix.length) : channel
}

function deviceStatusFor(
    shown: ShownDevice,
    gatewayDevices: GatewayDevice[]
): DeviceStatus {
    const gatewayDevice = gatewayDeviceFor(shown, gatewayDevices)

    return gatewayDevice
        ? deviceStatusByState[gatewayDevice.state]
        : 'disconnected'
}

function statusAfterReconnect(
    reported: DeviceStatus,
    device: BiosignalDevice,
    arrivalsByPort: Record<number, LatestArrival>,
    arrivalsAtLoss?: ArrivalsAtLoss
): DeviceStatus {
    const isAwaitingData =
        arrivalsAtLoss !== undefined &&
        !hasDataArrivedSince(arrivalsAtLoss, device, arrivalsByPort)

    return reported === 'connected' && isAwaitingData ? 'resuming' : reported
}

function arrivalsAtLossFor(
    devices: BiosignalDevice[],
    reportedStatusByKey: Record<string, DeviceStatus>,
    arrivalsByPort: Record<number, LatestArrival>,
    previous: Record<string, ArrivalsAtLoss>
) {
    return Object.fromEntries(
        devices.flatMap((device) => {
            const reported = reportedStatusByKey[device.key]
            const atLoss = previous[device.key]

            if (reported === 'reconnecting') {
                return [
                    [
                        device.key,
                        atLoss ?? latestArrivalsOf(device, arrivalsByPort),
                    ],
                ]
            }

            const isStillAwaitingData =
                atLoss !== undefined &&
                reported !== 'disconnected' &&
                !hasDataArrivedSince(atLoss, device, arrivalsByPort)

            return isStillAwaitingData ? [[device.key, atLoss]] : []
        })
    )
}

function latestArrivalsOf(
    device: BiosignalDevice,
    arrivalsByPort: Record<number, LatestArrival>
): ArrivalsAtLoss {
    return device.streams.map((stream) => arrivalsByPort[stream.wssPort])
}

function hasDataArrivedSince(
    arrivalsAtLoss: ArrivalsAtLoss,
    device: BiosignalDevice,
    arrivalsByPort: Record<number, LatestArrival>
) {
    return device.streams.some(
        (stream, i) => arrivalsByPort[stream.wssPort] !== arrivalsAtLoss[i]
    )
}

type ArrivalsAtLoss = (LatestArrival | undefined)[]

function haveSameKeys(first: object, second: object) {
    const firstKeys = Object.keys(first)
    const secondKeys = Object.keys(second)

    return (
        firstKeys.length === secondKeys.length &&
        firstKeys.every((key) => key in second)
    )
}

function statusWhile(
    isConnecting: boolean,
    reported: DeviceStatus
): DeviceStatus {
    return isConnecting && reported === 'disconnected' ? 'connecting' : reported
}

function identifiersReportedBy(
    devices: ShownDevice[],
    gatewayDevices: GatewayDevice[]
) {
    return Object.fromEntries(
        devices.flatMap((device) => {
            const reported = gatewayDeviceFor(
                device,
                gatewayDevices
            )?.identifier
            return reported ? [[device.key, reported]] : []
        })
    )
}

function identifierShownFor(
    given: DeviceIdentifier | undefined,
    reported: string | undefined
) {
    return given && reported ? { ...given, reported } : given
}

function gatewayDeviceFor(shown: ShownDevice, gatewayDevices: GatewayDevice[]) {
    const sameNamed = gatewayDevices.filter(
        (device) => device.deviceName === shown.name
    )
    return sameNamed[occurrenceOf(shown) - 1]
}

function occurrenceOf(shown: ShownDevice) {
    return shown.key === shown.name
        ? 1
        : Number(shown.key.slice(shown.name.length + repeatSeparator.length))
}

const repeatSeparator = ' #'

export function deviceLabelFor(index: number, deviceNames: string[]) {
    const name = deviceNames[index]
    const isRepeated =
        deviceNames.indexOf(name) !== deviceNames.lastIndexOf(name)
    const occurrence = deviceNames
        .slice(0, index + 1)
        .filter((earlier) => earlier === name).length

    return isRepeated ? `${name}${repeatSeparator}${occurrence}` : name
}

export function deviceKeysFor(deviceNames: string[]) {
    const numSeenByName: Record<string, number> = {}

    return deviceNames.map((name) => {
        const occurrence = (numSeenByName[name] ?? 0) + 1
        numSeenByName[name] = occurrence

        return occurrence === 1
            ? name
            : `${name}${repeatSeparator}${occurrence}`
    })
}

const deviceStatusByState: Record<GatewayDeviceState, DeviceStatus> = {
    disconnected: 'disconnected',
    connecting: 'connecting',
    connected: 'connected',
    streaming: 'connected',
    reconnecting: 'reconnecting',
    disconnecting: 'disconnecting',
}

export type DeviceStatus =
    | 'disconnected'
    | 'connecting'
    | 'connected'
    | 'reconnecting'
    | 'resuming'
    | 'disconnecting'

type GatewayDeviceState =
    | 'disconnected'
    | 'connecting'
    | 'connected'
    | 'streaming'
    | 'reconnecting'
    | 'disconnecting'

interface GatewayDevice {
    deviceName: string
    identifier?: string
    state: GatewayDeviceState
    streams: GatewayStream[]
}

interface GatewayStream {
    type: string
    listenPort: number
    channelNames: string[]
    sampleRateHz: number
    desc?: DescElement[]
    isBeingRecorded?: boolean
}

export interface StreamOptions {
    detectPeaks?: Omit<PeakDetectionOptions, 'sampleRate'>
    bandPowers?: Omit<BandPowerOptions, 'sampleRate'>
    downsampling?: Downsampling
    yLimits?: YLimits
    units?: string
}

interface ShownDevice {
    key: string
    name: string
    label: string
}

export interface BiosignalDevice extends ShownDevice {
    streams: BiosignalStream[]
    describedStreams: DescribedStream[]
}

interface BiosignalStream {
    name: string
    wssPort: number
    sampleRateHz?: number
    detectPeaks?: PeakDetectionOptions
    bandPowers?: BandPowerOptions
    channelNames?: string[]
    downsampling?: Downsampling
    yLimits?: YLimits
    units?: string
    channelUnits?: string[]
    isBeingRecorded?: boolean
}

function gatewayDevicesPlaying(
    recording: Recording,
    runOutDevices: boolean[]
): GatewayDevice[] {
    let numStreamsBefore = 0

    return recording.devices.map(({ deviceName, streams }, index) => ({
        deviceName,
        state: runOutDevices[index] ? 'disconnected' : 'streaming',
        streams: streams.map(({ type, channelNames, sampleRateHz, desc }) => ({
            type,
            channelNames,
            sampleRateHz,
            listenPort: playbackPortOf(numStreamsBefore++),
            desc,
        })),
    }))
}

function playbackPortOf(streamIndex: number) {
    return streamIndex + 1
}

function recordingSpanOf(recording: Recording) {
    const streams = recording.devices.flatMap((device) => device.streams)

    return {
        start: Math.min(...streams.map((stream) => stream.timestamps[0])),
        end: Math.max(...streams.map((stream) => stream.timestamps.at(-1)!)),
    }
}

const minLoopSeconds = 1

function playbackOf(
    recording: Recording,
    clockMs: number,
    isLooping: () => boolean
) {
    const streams = recording.devices.flatMap((device) => device.streams)
    const numPlayed = streams.map(() => 0)
    const { start: recordingStart, end: recordingEnd } =
        recordingSpanOf(recording)
    const totalSeconds = Math.floor(recordingEnd - recordingStart)
    const loopSeconds = Math.max(
        recordingEnd - recordingStart + shortestSampleIntervalOf(streams),
        minLoopSeconds
    )
    let startedAtMs = clockMs
    let lastClockMs = clockMs
    let pacedMs = clockMs
    let shownLoop = 0

    const pacedClockAt = (clockMs: number, speed: number) => {
        pacedMs += (clockMs - lastClockMs) * speed
        lastClockMs = clockMs
        return pacedMs
    }

    const seekTo = (
        seconds: number,
        retainedSecondsOfPort: (port: number) => number
    ) => {
        startedAtMs = pacedMs - seconds * 1000
        shownLoop = 0
        const position = recordingStart + seconds

        streams.forEach((stream, index) => {
            const firstShown =
                position - retainedSecondsOfPort(playbackPortOf(index))
            numPlayed[index] = endOfSamplesBefore(firstShown, stream)
        })
    }

    const startNewLoopIfDue = (
        nowMs: number,
        showsAllDataOfPort: (port: number) => boolean
    ) => {
        const loop = isLooping()
            ? Math.floor((nowMs - startedAtMs) / 1000 / loopSeconds)
            : 0

        if (loop <= shownLoop) {
            return []
        }

        shownLoop = loop

        return streams.flatMap((stream, index) => {
            const port = playbackPortOf(index)

            if (!showsAllDataOfPort(port)) {
                return []
            }

            numPlayed[index] = Math.max(
                numPlayed[index],
                loop * stream.timestamps.length
            )

            return [port]
        })
    }

    const takeSamplesDueBy = (nowMs: number) => {
        const dueBy = recordingStart + (nowMs - startedAtMs) / 1000
        const due: Record<number, StreamData[]> = {}

        streams.forEach((stream, index) => {
            const first = numPlayed[index]
            const end = endOfSamplesDueBy(dueBy, stream, first)

            if (end > first) {
                numPlayed[index] = end
                due[playbackPortOf(index)] = [
                    loopedSamplesBetween(first, end, stream),
                ]
            }
        })

        return due
    }

    const endOfSamplesDueBy = (
        dueBy: number,
        stream: RecordedStream,
        first: number
    ) => {
        const numSamples = stream.timestamps.length
        const limit = isLooping() && numSamples > 0 ? Infinity : numSamples
        let end = first

        while (end < limit && loopedTimestampAt(end, stream) <= dueBy) {
            end++
        }

        return end
    }

    const loopedTimestampAt = (index: number, stream: RecordedStream) => {
        const numSamples = stream.timestamps.length
        const loop = Math.floor(index / numSamples)

        return stream.timestamps[index % numSamples] + loop * loopSeconds
    }

    const loopedSamplesBetween = (
        first: number,
        end: number,
        stream: RecordedStream
    ): StreamData => {
        const numSamples = stream.timestamps.length
        const played: StreamData = { samples: [], timestamps: [] }

        for (let index = first; index < end;) {
            const loop = Math.floor(index / numSamples)
            const endOfLoop = Math.min(end, (loop + 1) * numSamples)
            const { samples, timestamps } = samplesBetween(
                index - loop * numSamples,
                endOfLoop - loop * numSamples,
                stream
            )

            played.samples.push(...samples)
            played.timestamps.push(
                ...timestamps.map((timestamp) => timestamp + loop * loopSeconds)
            )
            index = endOfLoop
        }

        return played
    }

    const progressAt = (nowMs: number): PlaybackProgress => {
        const elapsedSeconds = (nowMs - startedAtMs) / 1000

        return {
            elapsedSeconds: Math.min(
                Math.floor(
                    isLooping() ? elapsedSeconds % loopSeconds : elapsedSeconds
                ),
                totalSeconds
            ),
            totalSeconds,
        }
    }

    const isUnfinished = () =>
        isLooping() ||
        streams.some(
            (stream, index) => numPlayed[index] < stream.timestamps.length
        )

    const deviceIndexOfStream = recording.devices.flatMap((device, index) =>
        device.streams.map(() => index)
    )

    const runOutDevices = () =>
        recording.devices.map((_, deviceIndex) =>
            streams.every(
                (stream, index) =>
                    deviceIndexOfStream[index] !== deviceIndex ||
                    (!isLooping() &&
                        numPlayed[index] >= stream.timestamps.length)
            )
        )

    return {
        pacedClockAt,
        startNewLoopIfDue,
        takeSamplesDueBy,
        progressAt,
        isUnfinished,
        runOutDevices,
        seekTo,
    }
}

type Playback = ReturnType<typeof playbackOf>

interface KnownPeaks {
    recording: Recording
    timestampsByPort: Record<number, number[][]>
}

function withKnownPeaks(
    previous: KnownPeaks | undefined,
    recording: Recording,
    port: number,
    timestamps: number[][]
): KnownPeaks {
    const earlier =
        previous?.recording === recording ? previous.timestampsByPort : {}

    return { recording, timestampsByPort: { ...earlier, [port]: timestamps } }
}

function findPeaksOfWholeRecording(
    recording: Recording,
    streams: BiosignalStream[],
    onFound: (port: number, timestampsByChannel: number[][]) => void
) {
    const recorded = recording.devices.flatMap((device) => device.streams)

    recorded.forEach((stream, index) => {
        const port = playbackPortOf(index)
        const detectPeaks = streams.find(
            (shown) => shown.wssPort === port
        )?.detectPeaks

        if (detectPeaks) {
            createPeakFinder(detectPeaks.sampleRate).find(
                peakSearchesOfEachChannel(stream),
                (timestampsByChannel) => onFound(port, timestampsByChannel)
            )
        }
    })
}

function peakSearchesOfEachChannel(stream: RecordedStream): PeakSearch[] {
    const { samples, timestamps } = stream
    const channelCount = channelCountOf(stream)

    return Array.from({ length: channelCount }, (_, channel) => ({
        values: timestamps.map((_, i) => samples[i * channelCount + channel]),
        timestamps,
    }))
}

function endOfSamplesBefore(cutoff: number, stream: RecordedStream) {
    const index = stream.timestamps.findIndex(
        (timestamp) => timestamp >= cutoff
    )
    return index === -1 ? stream.timestamps.length : index
}

function shortestSampleIntervalOf(streams: RecordedStream[]) {
    const fastestSampleRate = Math.max(
        0,
        ...streams.map((stream) => stream.sampleRateHz)
    )

    return fastestSampleRate > 0 ? 1 / fastestSampleRate : 0
}

function samplesBetween(
    first: number,
    end: number,
    stream: RecordedStream
): StreamData {
    const channelCount = channelCountOf(stream)

    return {
        samples: stream.samples.slice(first * channelCount, end * channelCount),
        timestamps: stream.timestamps.slice(first, end),
    }
}

export interface PlaybackSeek {
    seconds: number
}

export interface PlaybackProgress {
    elapsedSeconds: number
    totalSeconds: number
}

function channelCountOf(data: { samples: number[]; timestamps: number[] }) {
    return data.samples.length / data.timestamps.length
}
