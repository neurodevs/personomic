import { createFft } from '@neurodevs/node-signal-processing'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import uPlot from 'uplot'

import {
    findPeaksInThisThread,
    PeakFinder,
    PeakFinderFactory,
} from '../peakFinding/peakFinders'
import BandPowers, { frequencyBands } from './BandPowers'
import CollapseToggle, {
    collapseToggleClassName,
    Toggle,
    useOwnToggleUnlessGiven,
} from './CollapseToggle'
import WindowPicker, {
    windowLabelFor,
    windowPickerClassName,
} from './WindowPicker'

export type Values = number[] | Float32Array | Float64Array

export interface StreamPlotProps {
    name: string
    samples?: Values
    timestamps?: Values
    width?: number
    height?: number
    windowSeconds?: number
    onWindowSecondsChange?: (seconds: number) => void
    nowTimestamp?: number
    markedTimestamp?: number
    onMarkTimestamp?: (timestamp: number) => void
    onScrubTo?: (rightEdgeTimestamp: number) => void
    sessionStartTimestamp?: number
    color?: string
    detectPeaks?: PeakDetectionOptions
    knownPeakTimestamps?: number[][]
    bandPowers?: BandPowerOptions
    channelNames?: string[]
    downsampling?: Downsampling
    yLimits?: YLimits
    units?: string
    channelUnits?: string[]
    toggle?: Toggle
}

export interface YLimits {
    min?: number
    max?: number
}

export type Downsampling = 'light' | 'medium' | 'heavy'

export interface PeakDetectionOptions {
    sampleRate: number
    channels?: string[]
    heartRateWindowSeconds?: number
    hrvWindowSeconds?: number
    hrvProvisionalAfterSeconds?: number
}

export interface BandPowerOptions {
    sampleRate: number
    windowSeconds: number
    channelsLeftOut?: string[]
}

const StreamPlot: React.FC<StreamPlotProps> = (props: StreamPlotProps) => {
    const {
        name,
        samples = [],
        timestamps = [],
        width,
        height = 60,
        windowSeconds = 10,
        onWindowSecondsChange,
        nowTimestamp,
        markedTimestamp,
        onMarkTimestamp,
        onScrubTo,
        sessionStartTimestamp = 0,
        color = '#8b93a7',
        detectPeaks,
        knownPeakTimestamps,
        bandPowers,
        channelNames,
        downsampling,
        yLimits,
        units,
        channelUnits,
        toggle,
    } = props

    const yMinLimit = yLimits?.min
    const yMaxLimit = yLimits?.max

    const channelsRef = useRef<HTMLDivElement>(null)
    const containerRefs = useRef<(HTMLDivElement | null)[]>([])
    const plotsRef = useRef<uPlot[]>([])
    const isFarFromScreenRef = useRef<boolean[]>([])
    const staleChannelsRef = useRef(new Set<number>())
    const drawChannelRef = useRef<(channel: number) => void>(() => {})
    const mergedBucketsRef = useRef<(MergedBuckets | undefined)[]>([])
    const lastDrawRef = useRef<LastDraw>(undefined)

    const [containerWidth, setContainerWidth] = useState(0)
    const plotWidth = width ?? containerWidth

    const { isOpen, onToggle: toggleHidden } = useOwnToggleUnlessGiven(toggle)
    const isHidden = !isOpen

    const channelCount =
        timestamps.length > 0 ? samples.length / timestamps.length : 0

    const plottedChannelCount = isHidden ? 0 : channelCount

    const yAxisLabels = Array.from({ length: channelCount }, (_, channel) =>
        shownUnitOf(units ?? channelUnits?.[channel])
    )
    const yAxisLabelsKey = yAxisLabels.join('\n')

    const toggleHiddenUnlessClickedOnControls = useCallback(
        (event: React.MouseEvent) => {
            const clicked = event.target as Element

            if (
                !clicked.closest(
                    `.${windowPickerClassName}, .${collapseToggleClassName}`
                )
            ) {
                toggleHidden()
            }
        },
        [toggleHidden]
    )

    const onMarkTimestampRef = useRef(onMarkTimestamp)
    onMarkTimestampRef.current = onMarkTimestamp

    const markTimestampIfGraphClicked = useCallback(
        (event: React.MouseEvent<HTMLElement>) => {
            if (hasScrubbedRef.current) {
                hasScrubbedRef.current = false
                event.stopPropagation()
                return
            }

            const channel = Number(event.currentTarget.dataset.channel)
            const plot = plotsRef.current[channel]
            const markTimestamp = onMarkTimestampRef.current

            if (markTimestamp && isOnGraph(plot, event)) {
                const graphLeft = plot.over.getBoundingClientRect().left

                event.stopPropagation()
                markTimestamp(plot.posToVal(event.clientX - graphLeft, 'x'))
            }
        },
        []
    )

    const onScrubToRef = useRef(onScrubTo)
    onScrubToRef.current = onScrubTo

    const hasScrubbedRef = useRef(false)
    const stopScrubbingRef = useRef<() => void>(undefined)

    useEffect(() => () => stopScrubbingRef.current?.(), [])

    const startScrubbingIfGraphPressed = (
        event: React.MouseEvent,
        channel: number
    ) => {
        const plot = plotsRef.current[channel]

        if (!onScrubTo || !isOnGraph(plot, event)) {
            return
        }

        event.preventDefault()

        const { min = 0, max = 0 } = plot.scales.x
        const secondsPerPixel =
            (max - min) / plot.over.getBoundingClientRect().width
        const pressedX = event.clientX

        hasScrubbedRef.current = false

        const scrub = (move: MouseEvent) => {
            const draggedPixels = move.clientX - pressedX

            if (
                hasScrubbedRef.current ||
                Math.abs(draggedPixels) >= minScrubPixels
            ) {
                hasScrubbedRef.current = true
                onScrubToRef.current?.(max - draggedPixels * secondsPerPixel)
            }
        }

        const stopScrubbing = () => {
            window.removeEventListener('mousemove', scrub)
            window.removeEventListener('mouseup', stopScrubbing)
            stopScrubbingRef.current = undefined
        }

        stopScrubbingRef.current?.()
        window.addEventListener('mousemove', scrub)
        window.addEventListener('mouseup', stopScrubbing)
        stopScrubbingRef.current = stopScrubbing
    }

    const markedTimestampRef = useRef(markedTimestamp)
    markedTimestampRef.current = markedTimestamp

    const sessionStartTimestampRef = useRef(sessionStartTimestamp)
    sessionStartTimestampRef.current = sessionStartTimestamp

    const labelFor = (channel: number) =>
        channelNames?.length === channelCount
            ? channelNames[channel]
            : `CH ${channel + 1}`

    const peakSampleRate = detectPeaks?.sampleRate
    const peakChannels = detectPeaks?.channels
    const peakChannelsKey = peakChannels?.join('\n')
    const channelNamesKey = channelNames?.join('\n')

    const peakFinder = useMemo(
        () =>
            peakSampleRate !== undefined
                ? createPeakFinder(peakSampleRate)
                : undefined,
        [peakSampleRate]
    )
    const currentPeakFinderRef = useRef(peakFinder)
    currentPeakFinderRef.current = peakFinder

    const valuesOf = (channel: number, from = 0) =>
        Array.from(
            { length: timestamps.length - from },
            (_, offset) => samples[(from + offset) * channelCount + channel]
        )

    const eachChannel = <T,>(valueFor: (channel: number) => T) =>
        Array.from({ length: channelCount }, (_, channel) => valueFor(channel))

    const occurrencesRef = useRef<ValueOccurrences[]>([])
    const lastCountedTimestampRef = useRef(-Infinity)

    useEffect(() => {
        const latestTimestamp = timestamps[timestamps.length - 1]

        if (
            occurrencesRef.current.length !== channelCount ||
            latestTimestamp < lastCountedTimestampRef.current
        ) {
            occurrencesRef.current = eachChannel(noOccurrences)
            lastCountedTimestampRef.current = -Infinity
        }

        const firstUncounted = firstIndexAfter(
            timestamps,
            lastCountedTimestampRef.current
        )

        for (let i = firstUncounted; i < timestamps.length; i++) {
            for (let channel = 0; channel < channelCount; channel++) {
                countOccurrence(
                    occurrencesRef.current[channel],
                    samples[i * channelCount + channel]
                )
            }
        }

        if (latestTimestamp !== undefined) {
            lastCountedTimestampRef.current = latestTimestamp
        }
    }, [timestamps, samples])

    const peakDetectionTick = Math.floor(
        timestamps[timestamps.length - 1] / peakDetectionIntervalSeconds
    )

    const isPeakChannel = (channel: number) =>
        peakChannels?.includes(labelFor(channel)) ?? true

    const shownChannels = Array.from(
        { length: plottedChannelCount },
        (_, channel) => channel
    ).sort(
        (a, b) => Number(isShownBelowPeaks(a)) - Number(isShownBelowPeaks(b))
    )

    function isShownBelowPeaks(channel: number) {
        return detectPeaks !== undefined && !isPeakChannel(channel)
    }

    const lastShownChannel = shownChannels[shownChannels.length - 1]

    const settledBeatsRef = useRef<(SettledBeats | undefined)[]>([])

    const [detected, setDetected] = useState<DetectedPeaks>()

    useEffect(() => {
        if (!peakFinder || knownPeakTimestamps) {
            return
        }

        const span = {
            earliest: timestamps[0],
            latest: timestamps[timestamps.length - 1],
        }

        const firstDetected = (earlier: SettledBeats | undefined) =>
            earlier && span.latest >= earlier.latest
                ? firstIndexAtOrAfter(
                      timestamps,
                      earlier.settledUntil - secondsDetectedBeforeUnsettledBeats
                  )
                : 0

        const searchedChannels = eachChannel((channel) => channel).filter(
            isPeakChannel
        )

        const searches = searchedChannels.map((channel) => {
            const from = firstDetected(settledBeatsRef.current[channel])

            return {
                values: valuesOf(channel, from),
                timestamps: Array.from(timestamps.slice(from)),
            }
        })

        peakFinder.find(searches, (peakTimestampsBySearch) => {
            if (currentPeakFinderRef.current !== peakFinder) {
                return
            }

            settledBeatsRef.current = eachChannel((channel) => {
                const search = searchedChannels.indexOf(channel)

                return search === -1
                    ? undefined
                    : withNewlySettledBeats(
                          settledBeatsRef.current[channel],
                          new Set(peakTimestampsBySearch[search]),
                          span
                      )
            })

            setDetected({
                peakFinder,
                peakTimestampsByChannel: settledBeatsRef.current.map(
                    (settled) => settled?.peakTimestamps ?? new Set<number>()
                ),
            })
        })
    }, [
        peakFinder,
        peakDetectionTick,
        channelCount,
        peakChannelsKey,
        channelNamesKey,
        knownPeakTimestamps,
    ])

    const detectedPeakTimestampsByChannel =
        detected && detected.peakFinder === peakFinder && !knownPeakTimestamps
            ? detected.peakTimestampsByChannel
            : undefined

    const knownPeakTimestampsByChannel = useMemo(
        () =>
            peakFinder &&
            knownPeakTimestamps &&
            eachChannel((channel) =>
                isPeakChannel(channel)
                    ? peakTimestampsWithin(
                          knownPeakTimestamps[channel] ?? [],
                          timestamps
                      )
                    : new Set<number>()
            ),
        [
            peakFinder,
            knownPeakTimestamps,
            timestamps,
            channelCount,
            peakChannelsKey,
            channelNamesKey,
        ]
    )

    const peakTimestampsByChannel =
        knownPeakTimestampsByChannel ||
        detectedPeakTimestampsByChannel ||
        undefined

    const hasPeakMarkers = peakFinder !== undefined

    const latestTimestamp = timestamps[timestamps.length - 1]
    const [firstTimestamp, setFirstTimestamp] = useState<number>()

    if (
        timestamps.length > 0 &&
        (firstTimestamp === undefined || latestTimestamp < firstTimestamp)
    ) {
        setFirstTimestamp(timestamps[0])
    }

    const heartRateWindowSeconds = detectPeaks?.heartRateWindowSeconds

    const heartRateStatus =
        heartRateWindowSeconds !== undefined && firstTimestamp !== undefined
            ? heartRateStatusFor(
                  peakTimestampsByChannel ?? [],
                  heartRateWindowSeconds,
                  { first: firstTimestamp, latest: latestTimestamp }
              )
            : undefined

    const hrvWindowSeconds = detectPeaks?.hrvWindowSeconds
    const beatsByChannelRef = useRef<number[][]>([])
    const [hrvMilliseconds, setHrvMilliseconds] = useState<number>()

    useEffect(() => {
        if (
            hrvWindowSeconds === undefined ||
            peakTimestampsByChannel === undefined ||
            latestTimestamp === undefined
        ) {
            return
        }

        const hasRestarted =
            beatsByChannelRef.current.length !==
                peakTimestampsByChannel.length ||
            beatsByChannelRef.current.some(
                (beats) => beats[beats.length - 1] > latestTimestamp
            )

        const beatsSoFar = hasRestarted
            ? peakTimestampsByChannel.map(() => [])
            : beatsByChannelRef.current

        beatsByChannelRef.current = beatsSoFar.map((beats, channel) =>
            withSettledBeats(beats, peakTimestampsByChannel[channel], {
                earliest: latestTimestamp - hrvWindowSeconds,
                latest: latestTimestamp - beatSettlingSeconds,
            })
        )

        setHrvMilliseconds(rmssdMillisecondsFor(beatsByChannelRef.current))
    }, [peakTimestampsByChannel, hrvWindowSeconds])

    const hrvStatus =
        hrvWindowSeconds !== undefined && firstTimestamp !== undefined
            ? hrvStatusFor(
                  hrvMilliseconds,
                  {
                      reliableAfterSeconds: hrvWindowSeconds,
                      provisionalAfterSeconds:
                          detectPeaks?.hrvProvisionalAfterSeconds,
                  },
                  { first: firstTimestamp, latest: latestTimestamp }
              )
            : undefined

    const bandPowerSampleRate = bandPowers?.sampleRate
    const bandPowerWindowSeconds = bandPowers?.windowSeconds

    const bandPowerWindowEnd = nowTimestamp ?? latestTimestamp

    const bandPowerTick = Math.floor(
        bandPowerWindowEnd / bandPowerIntervalSeconds
    )

    const bandPowersByChannel = useMemo(
        () =>
            bandPowerSampleRate !== undefined &&
            bandPowerWindowSeconds !== undefined
                ? eachChannel((channel) => {
                      const from = lastIndexAtOrBefore(
                          timestamps,
                          bandPowerWindowEnd - bandPowerWindowSeconds
                      )

                      return relativeBandPowersFor(
                          valuesOf(channel, from),
                          timestamps.slice(from),
                          {
                              sampleRate: bandPowerSampleRate,
                              windowSeconds: bandPowerWindowSeconds,
                              windowEnd: bandPowerWindowEnd,
                          }
                      )
                  })
                : undefined,
        [
            bandPowerSampleRate,
            bandPowerWindowSeconds,
            bandPowerTick,
            channelCount,
        ]
    )

    const channelsLeftOut = bandPowers?.channelsLeftOut

    const hasBandPowers = (channel: number) =>
        !channelsLeftOut?.includes(labelFor(channel))

    const labelledBandPowerChannel =
        bandPowerWindowSeconds !== undefined
            ? shownChannels.find(hasBandPowers)
            : undefined

    const bandPowerWindowForRef = useRef<
        (channel: number) => BandPowerWindow | undefined
    >(() => undefined)

    bandPowerWindowForRef.current = (channel) =>
        bandPowerWindowSeconds !== undefined &&
        bandPowerWindowEnd !== undefined &&
        hasBandPowers(channel)
            ? {
                  start: bandPowerWindowEnd - bandPowerWindowSeconds,
                  end: bandPowerWindowEnd,
                  label:
                      channel === labelledBandPowerChannel
                          ? `Band power window (${durationLabelFor(bandPowerWindowSeconds)})`
                          : undefined,
              }
            : undefined

    const averageBandPowers =
        bandPowersByChannel &&
        averageBandPowersOf(
            bandPowersByChannel.filter((_, channel) => hasBandPowers(channel))
        )

    useEffect(() => {
        if (width !== undefined) {
            return
        }

        const observer = new ResizeObserverComponent(([entry]) =>
            setContainerWidth(entry.contentRect.width)
        )

        observer.observe(channelsRef.current!)

        return () => observer.disconnect()
    }, [width])

    const rightEdgeTimestamp = nowTimestamp ?? timestamps[timestamps.length - 1]

    const leftEdgeTimestamp = Number.isFinite(windowSeconds)
        ? rightEdgeTimestamp - windowSeconds
        : (timestamps[0] ?? rightEdgeTimestamp)

    const shownSeconds = rightEdgeTimestamp - leftEdgeTimestamp

    const firstVisible = firstIndexAtOrAfter(timestamps, leftEdgeTimestamp)

    const numBuckets = downsampling
        ? (plotWidth * pointsPerPixelByDownsampling[downsampling]) / 2
        : plotWidth * uPlot.pxRatio
    const bucketSeconds = downsampling
        ? shownSeconds / numBuckets
        : steadyAsTheWindowGrows(shownSeconds / numBuckets)

    const isEverySampleDrawable =
        !downsampling && timestamps.length - firstVisible <= 2 * numBuckets

    const isMerged = numBuckets > 0 && !isEverySampleDrawable
    const isShownAsBand = isMerged && !downsampling

    useEffect(() => {
        const plots = Array.from(
            { length: plottedChannelCount },
            (_, channel) =>
                new uPlot(
                    channelPlotOptionsFor({
                        width: plotWidth,
                        height,
                        labelsTime: channel === lastShownChannel,
                        labelsBandPowerWindow:
                            channel === labelledBandPowerChannel,
                        color,
                        hasPeakMarkers,
                        isShownAsBand,
                        yLimits: { min: yMinLimit, max: yMaxLimit },
                        yAxisLabel: yAxisLabels[channel],
                        occurrencesOf: () => occurrencesRef.current[channel],
                        markedTimestampOf: () => markedTimestampRef.current,
                        sessionStartTimestampOf: () =>
                            sessionStartTimestampRef.current,
                        bandPowerWindowOf: () =>
                            bandPowerWindowForRef.current(channel),
                    }),
                    emptyDataFor(hasPeakMarkers, isShownAsBand),
                    containerRefs.current[channel]!
                )
        )

        plotsRef.current = plots

        return () => plots.forEach((plot) => plot.destroy())
    }, [
        plottedChannelCount,
        lastShownChannel,
        labelledBandPowerChannel,
        color,
        hasPeakMarkers,
        isShownAsBand,
        yMinLimit,
        yMaxLimit,
        yAxisLabelsKey,
    ])

    useEffect(() => {
        if (!IntersectionObserverComponent || plottedChannelCount === 0) {
            return
        }

        const containers = containerRefs.current.slice(0, plottedChannelCount)

        const observer = new IntersectionObserverComponent(
            (entries) => {
                for (const { target, isIntersecting } of entries) {
                    const channel = containers.indexOf(target as HTMLDivElement)

                    isFarFromScreenRef.current[channel] = !isIntersecting

                    if (
                        isIntersecting &&
                        staleChannelsRef.current.delete(channel)
                    ) {
                        drawChannelRef.current(channel)
                    }
                }
            },
            { rootMargin: `${drawnBeyondScreenPx}px 0px` }
        )

        containers.forEach(
            (container) => container && observer.observe(container)
        )

        return () => {
            observer.disconnect()
            isFarFromScreenRef.current = []
            staleChannelsRef.current.clear()
        }
    }, [plottedChannelCount])

    useEffect(() => {
        plotsRef.current.forEach((plot) => plot.redraw(false))
    }, [markedTimestamp, sessionStartTimestamp])

    useEffect(() => {
        plotsRef.current.forEach((plot, channel) =>
            plot.setSize({
                width: plotWidth,
                height: plotHeightFor(height, {
                    labelsTime: channel === lastShownChannel,
                    labelsBandPowerWindow: channel === labelledBandPowerChannel,
                }),
            })
        )
    }, [
        plotWidth,
        height,
        plottedChannelCount,
        lastShownChannel,
        labelledBandPowerChannel,
    ])

    useEffect(() => {
        if (plotWidth === 0) {
            return undefined
        }

        const drawChannel = (channel: number) => {
            const plot = plotsRef.current[channel]

            if (!plot) {
                return
            }

            const series: ChannelSeries = {
                timestamps,
                samples,
                channelCount,
                channel,
                peakTimestamps: peakTimestampsByChannel?.[channel],
            }

            const merged = isMerged
                ? mergedPerBucket(
                      series,
                      firstVisible,
                      bucketSeconds,
                      mergedBucketsRef.current[channel]
                  )
                : undefined

            mergedBucketsRef.current[channel] = merged

            const pointsOf = () =>
                merged?.buckets.flatMap((bucket) => bucket.points) ??
                pointsBetween(series, firstVisible, timestamps.length)

            const peakMarkersOf = (all: Point[]) =>
                all.map((point) =>
                    point.isPeak ? gapIfMissing(point.value) : null
                )

            const summaries = merged?.buckets.map((bucket) => bucket.summary)

            const dataOfPoints = (points: Point[]): uPlot.AlignedData => [
                points.map((point) => point.timestamp),
                points.map((point) => gapIfMissing(point.value)),
                ...(hasPeakMarkers ? [peakMarkersOf(points)] : []),
            ]

            plot.batch(() => {
                plot.setData(
                    isShownAsBand && summaries
                        ? [
                              summaries.map((summary) => summary.timestamp),
                              averagedOverNeighbouringPixels(summaries),
                              ...(hasPeakMarkers
                                  ? [summaries.map(() => null)]
                                  : []),
                              summaries.map((summary) =>
                                  gapIfMissing(summary.max)
                              ),
                              summaries.map((summary) =>
                                  gapIfMissing(summary.min)
                              ),
                          ]
                        : dataOfPoints(pointsOf())
                )

                if (rightEdgeTimestamp !== undefined) {
                    plot.setScale('x', {
                        min: leftEdgeTimestamp,
                        max: rightEdgeTimestamp,
                    })
                }
            })
        }

        drawChannelRef.current = drawChannel

        const view: LastDraw = {
            plots: plotsRef.current,
            windowSeconds,
            plotWidth,
            downsampling,
            rightEdgeTimestamp,
            detectedPeakTimestampsByChannel,
        }

        const drawChannelsNearTheScreen = () => {
            lastDrawRef.current = view

            plotsRef.current.forEach((_, channel) => {
                if (isFarFromScreenRef.current[channel]) {
                    staleChannelsRef.current.add(channel)
                } else {
                    staleChannelsRef.current.delete(channel)
                    drawChannel(channel)
                }
            })
        }

        const secondsUntilTheTraceMovesAPixel = secondsUntilAPixelOfMovement(
            lastDrawRef.current,
            view,
            shownSeconds / (plotWidth * uPlot.pxRatio)
        )

        if (secondsUntilTheTraceMovesAPixel > 0) {
            const timeout = setTimeout(
                drawChannelsNearTheScreen,
                secondsUntilTheTraceMovesAPixel * 1000
            )
            return () => clearTimeout(timeout)
        }

        drawChannelsNearTheScreen()
        return undefined
    }, [
        timestamps,
        samples,
        peakTimestampsByChannel,
        nowTimestamp,
        windowSeconds,
        plotWidth,
        downsampling,
        plottedChannelCount,
        color,
    ])

    const plotStyle: PlotStyle = {
        '--stream-color': color,
        '--y-axis-width': `${yAxisWidth + yAxisLabelSize}px`,
        '--channel-name-length': Math.max(
            0,
            ...Array.from(
                { length: channelCount },
                (_, channel) => labelFor(channel).length
            )
        ),
    }

    return (
        <section
            className={[
                'stream-plot',
                onMarkTimestamp && 'stream-plot--marks-time',
                onScrubTo && 'stream-plot--scrubs-time',
            ]
                .filter(Boolean)
                .join(' ')}
            style={plotStyle}
            data-testid={`stream-plot-${name}`}
            onClick={toggleHiddenUnlessClickedOnControls}
        >
            <header className="stream-plot__header">
                <CollapseToggle
                    label={`${name} plots`}
                    isExpanded={isOpen}
                    onToggle={toggleHidden}
                />
                <span className="stream-plot__indicator" />
                <span className="stream-plot__name">{name}</span>
                {bandPowersByChannel && channelCount > 0 && (
                    <span className="stream-plot__average-band-powers">
                        <span className="stream-plot__readout-label">
                            Average (last{' '}
                            {durationLabelFor(bandPowerWindowSeconds!)})
                        </span>
                        <BandPowers powers={averageBandPowers} />
                    </span>
                )}
                {units !== undefined && channelCount > 0 && (
                    <Readout
                        kind="latest"
                        label="Latest"
                        value={latestValuesWithUnits(
                            Array.from(samples.slice(-channelCount)),
                            units
                        )}
                    />
                )}
                {heartRateStatus && (
                    <Readout
                        kind="heart-rate"
                        label="Heart rate"
                        value={heartRateStatus}
                    />
                )}
                {hrvStatus && (
                    <Readout kind="hrv" label="HRV (RMSSD)" {...hrvStatus} />
                )}
                <span className="stream-plot__meta">
                    {channelCount > 0 && !isHidden ? (
                        <>
                            {channelCount} ch ·{' '}
                            <WindowPicker
                                seconds={windowSeconds}
                                onChange={onWindowSecondsChange}
                            />
                        </>
                    ) : (
                        metaWithoutWindowFor(channelCount)
                    )}
                </span>
            </header>
            <div ref={channelsRef} className="stream-plot__channels">
                {shownChannels.map((channel) => (
                    <div
                        key={channel}
                        ref={(container) => {
                            containerRefs.current[channel] = container
                        }}
                        className="stream-plot__channel"
                        data-channel={channel}
                        onMouseDown={(event) =>
                            startScrubbingIfGraphPressed(event, channel)
                        }
                        onClick={markTimestampIfGraphClicked}
                    >
                        {(channelCount > 1 || bandPowersByChannel) && (
                            <div className="stream-plot__channel-header">
                                <span className="stream-plot__channel-name">
                                    {labelFor(channel)}
                                </span>
                                {bandPowersByChannel &&
                                    hasBandPowers(channel) && (
                                        <BandPowers
                                            powers={
                                                bandPowersByChannel[channel]
                                            }
                                        />
                                    )}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </section>
    )
}

export default StreamPlot

export let ResizeObserverComponent = globalThis.ResizeObserver

export function setResizeObserverComponent(component: typeof ResizeObserver) {
    ResizeObserverComponent = component
}

const minScrubPixels = 3

const drawnBeyondScreenPx = 300

function isOnGraph(plot: uPlot, event: React.MouseEvent) {
    const graph = plot.over.getBoundingClientRect()

    return (
        event.clientX >= graph.left &&
        event.clientX <= graph.right &&
        event.clientY >= graph.top &&
        event.clientY <= graph.bottom
    )
}

function metaWithoutWindowFor(channelCount: number) {
    return channelCount === 0
        ? 'Awaiting signal'
        : `${channelCount} ch · Hidden`
}

type PlotStyle = React.CSSProperties & {
    '--stream-color': string
    '--y-axis-width': string
    '--channel-name-length': number
}

const peakDetectionIntervalSeconds = 0.5
const bandPowerIntervalSeconds = 0.5

const pointsPerPixelByDownsampling: Record<Downsampling, number> = {
    light: 2,
    medium: 1,
    heavy: 0.5,
}

interface ChannelSeries {
    timestamps: Values
    samples: Values
    channelCount: number
    channel: number
    peakTimestamps?: Set<number>
}

interface Point {
    timestamp: number
    value: number
    isPeak: boolean
}

interface MergedBucket {
    bucket: number
    points: Point[]
    summary: BucketSummary
}

interface BucketSummary {
    timestamp: number
    sum: number
    count: number
    min: number
    max: number
}

type LastDraw =
    | {
          plots: uPlot[]
          windowSeconds: number
          plotWidth: number
          downsampling?: Downsampling
          rightEdgeTimestamp: number
          detectedPeakTimestampsByChannel?: Set<number>[]
      }
    | undefined

interface MergedBuckets {
    bucketSeconds: number
    channelCount: number
    peakTimestamps?: Set<number>
    firstTimestamp: number
    buckets: MergedBucket[]
}

interface ReadoutProps {
    kind: string
    label: string
    value: string
    note?: string
}

const Readout: React.FC<ReadoutProps> = ({ kind, label, value, note }) => (
    <span className={`stream-plot__readout stream-plot__readout--${kind}`}>
        <span className="stream-plot__readout-label">{label}</span>
        <span className="stream-plot__readout-value">{value}</span>
        {note && <span className="stream-plot__readout-note">{note}</span>}
    </span>
)

function latestValuesWithUnits(values: number[], units: string) {
    const separator = units === '%' ? '' : ' '

    return values
        .map((value) => `${Number(value.toFixed(1))}${separator}${units}`)
        .join(', ')
}

function secondsUntilAPixelOfMovement(
    lastDraw: LastDraw,
    view: NonNullable<LastDraw>,
    secondsPerPixel: number
) {
    const isSameView =
        lastDraw?.plots === view.plots &&
        lastDraw.windowSeconds === view.windowSeconds &&
        lastDraw.plotWidth === view.plotWidth &&
        lastDraw.downsampling === view.downsampling &&
        lastDraw.detectedPeakTimestampsByChannel ===
            view.detectedPeakTimestampsByChannel

    const secondsSinceLastDraw =
        view.rightEdgeTimestamp - (lastDraw?.rightEdgeTimestamp ?? NaN)

    return isSameView &&
        Number.isFinite(secondsPerPixel) &&
        secondsSinceLastDraw >= 0
        ? secondsPerPixel - secondsSinceLastDraw
        : 0
}

function averagedOverNeighbouringPixels(summaries: BucketSummary[]) {
    const reach = 4
    let sum = 0
    let count = 0

    const include = (i: number, sign: number) => {
        const summary = summaries[i]

        if (summary) {
            sum += sign * summary.sum
            count += sign * summary.count
        }
    }

    for (let i = 0; i < reach; i++) {
        include(i, 1)
    }

    return summaries.map((summary, i) => {
        include(i + reach, 1)
        include(i - reach - 1, -1)
        return summary.count > 0 ? sum / count : null
    })
}

function gapIfMissing(value: number) {
    return isMissing(value) ? null : value
}

function isMissing(value: number) {
    return !Number.isFinite(value)
}

function steadyAsTheWindowGrows(bucketSeconds: number) {
    const stepsPerDoubling = 4
    return (
        2 **
        (Math.floor(Math.log2(bucketSeconds) * stepsPerDoubling) /
            stepsPerDoubling)
    )
}

function mergedPerBucket(
    series: ChannelSeries,
    firstVisible: number,
    bucketSeconds: number,
    earlier: MergedBuckets | undefined
): MergedBuckets {
    const { timestamps } = series
    const end = timestamps.length
    const bucketOf = (i: number) => Math.floor(timestamps[i] / bucketSeconds)

    const indexAfterBucket = (bucket: number) => {
        let low = firstVisible
        let high = end

        while (low < high) {
            const middle = (low + high) >> 1

            if (bucketOf(middle) > bucket) {
                high = middle
            } else {
                low = middle + 1
            }
        }

        return low
    }

    if (firstVisible >= end) {
        return {
            ...keyOf(series, bucketSeconds),
            firstTimestamp: NaN,
            buckets: [],
        }
    }

    const firstBucket = bucketOf(firstVisible)
    const latestBucket = bucketOf(end - 1)
    const firstTimestamp = timestamps[firstVisible]

    const reused = isStillValid(earlier, series, bucketSeconds, {
        firstTimestamp,
        latestBucket,
    })
        ? earlier!.buckets.filter(
              ({ bucket }) =>
                  bucket < latestBucket &&
                  (earlier!.firstTimestamp === firstTimestamp
                      ? bucket >= firstBucket
                      : bucket > firstBucket)
          )
        : []

    const head =
        reused[0]?.bucket === firstBucket
            ? []
            : bucketsBetween(
                  series,
                  firstVisible,
                  indexAfterBucket(firstBucket),
                  bucketSeconds
              )

    const lastKnownBucket = (reused.at(-1) ?? head.at(-1))!.bucket

    const tail = bucketsBetween(
        series,
        indexAfterBucket(lastKnownBucket),
        end,
        bucketSeconds
    )

    return {
        ...keyOf(series, bucketSeconds),
        firstTimestamp,
        buckets: [...head, ...reused, ...tail],
    }
}

function keyOf(series: ChannelSeries, bucketSeconds: number) {
    return {
        bucketSeconds,
        channelCount: series.channelCount,
        peakTimestamps: series.peakTimestamps,
    }
}

function isStillValid(
    earlier: MergedBuckets | undefined,
    series: ChannelSeries,
    bucketSeconds: number,
    now: { firstTimestamp: number; latestBucket: number }
) {
    const earlierLatest = earlier?.buckets.at(-1)

    return (
        earlier !== undefined &&
        earlierLatest !== undefined &&
        earlier.bucketSeconds === bucketSeconds &&
        earlier.channelCount === series.channelCount &&
        earlier.peakTimestamps === series.peakTimestamps &&
        earlier.firstTimestamp <= now.firstTimestamp &&
        earlierLatest.bucket <= now.latestBucket
    )
}

function bucketsBetween(
    series: ChannelSeries,
    from: number,
    to: number,
    bucketSeconds: number
) {
    const { timestamps, samples, channelCount, channel, peakTimestamps } =
        series
    const valueAt = (i: number) => samples[i * channelCount + channel]
    const buckets: MergedBucket[] = []

    let bucket: number | undefined
    let minIdx = 0
    let maxIdx = 0
    let minValue = 0
    let maxValue = 0
    let peakIdxs: number[] = []
    let sum = 0
    let timestampSum = 0
    let numTimestamps = 0
    let count = 0

    const keepBucket = () => {
        const idxs = [...new Set([minIdx, maxIdx, ...peakIdxs])].sort(
            (a, b) => a - b
        )

        buckets.push({
            bucket: bucket!,
            points: idxs.map((i) => pointAt(series, i)),
            summary: {
                timestamp: timestampSum / numTimestamps,
                sum,
                count,
                min: minValue,
                max: maxValue,
            },
        })
    }

    for (let i = from; i < to; i++) {
        const bucketOfSample = Math.floor(timestamps[i] / bucketSeconds)
        const value = valueAt(i)

        if (bucketOfSample !== bucket) {
            if (bucket !== undefined) {
                keepBucket()
            }

            bucket = bucketOfSample
            minIdx = i
            maxIdx = i
            minValue = value
            maxValue = value
            peakIdxs = []
            sum = 0
            timestampSum = 0
            numTimestamps = 0
            count = 0
        } else if (count === 0 && !isMissing(value)) {
            minIdx = i
            maxIdx = i
            minValue = value
            maxValue = value
        } else if (value < minValue && !isMissing(value)) {
            minIdx = i
            minValue = value
        } else if (value > maxValue && !isMissing(value)) {
            maxIdx = i
            maxValue = value
        }

        if (!isMissing(value)) {
            sum += value
            count++
        }

        timestampSum += timestamps[i]
        numTimestamps++

        if (peakTimestamps?.has(timestamps[i])) {
            peakIdxs.push(i)
        }
    }

    if (bucket !== undefined) {
        keepBucket()
    }

    return buckets
}

function pointsBetween(series: ChannelSeries, from: number, to: number) {
    return Array.from({ length: Math.max(0, to - from) }, (_, offset) =>
        pointAt(series, from + offset)
    )
}

function pointAt(series: ChannelSeries, i: number): Point {
    const { timestamps, samples, channelCount, channel, peakTimestamps } =
        series
    const timestamp = timestamps[i]

    return {
        timestamp,
        value: samples[i * channelCount + channel],
        isPeak: peakTimestamps?.has(timestamp) ?? false,
    }
}

function firstIndexAtOrAfter(timestamps: Values, cutoff: number) {
    let low = 0
    let high = timestamps.length

    while (low < high) {
        const middle = (low + high) >> 1

        if (timestamps[middle] >= cutoff) {
            high = middle
        } else {
            low = middle + 1
        }
    }

    return low
}

interface PlotAppearance {
    width: number
    height: number
    labelsTime: boolean
    labelsBandPowerWindow: boolean
    color: string
    hasPeakMarkers: boolean
    isShownAsBand: boolean
    yLimits: YLimits
    yAxisLabel: string
    occurrencesOf: () => ValueOccurrences | undefined
    markedTimestampOf: () => number | undefined
    sessionStartTimestampOf: () => number
    bandPowerWindowOf: () => BandPowerWindow | undefined
}

interface BandPowerWindow {
    start: number
    end: number
    label?: string
}

function emptyDataFor(
    hasPeakMarkers: boolean,
    isShownAsBand: boolean
): uPlot.AlignedData {
    const numSeries = 2 + Number(hasPeakMarkers) + 2 * Number(isShownAsBand)
    const [times, ...values] = Array.from(
        { length: numSeries },
        (): number[] => []
    )
    return [times, ...values]
}

function channelPlotOptionsFor(appearance: PlotAppearance): uPlot.Options {
    const {
        width,
        height,
        labelsTime,
        labelsBandPowerWindow,
        color,
        hasPeakMarkers,
        isShownAsBand,
        yLimits,
        yAxisLabel,
        occurrencesOf,
        markedTimestampOf,
        sessionStartTimestampOf,
        bandPowerWindowOf,
    } = appearance

    return {
        width,
        height: plotHeightFor(height, { labelsTime, labelsBandPowerWindow }),
        padding: [
            labelsBandPowerWindow
                ? yPadding + bandPowerWindowLabelHeight
                : yPadding,
            0,
            yPadding,
            0,
        ],
        legend: { show: false },
        cursor: { show: false },
        scales: {
            x: { time: false },
            y: {
                range: (plot, min, max) =>
                    yRangeFor(plot, { min, max }, yLimits),
            },
        },
        axes: [
            labelsTime ? labeledXAxis : unlabeledXAxis,
            { ...yAxis, label: yAxisLabel },
        ],
        hooks: {
            draw: [
                (plot) => drawOccurrenceStrip(plot, occurrencesOf(), color),
                (plot) =>
                    drawTimeMarker(plot, markedTimestampOf(), {
                        labelsTime,
                        sessionStartTimestamp: sessionStartTimestampOf(),
                    }),
                (plot) => drawBandPowerWindow(plot, bandPowerWindowOf()),
            ],
        },
        series: [
            {},
            isShownAsBand
                ? { stroke: color, width: 1.5 }
                : {
                      stroke: color,
                      width: 1.5,
                      fill: (plot) => fadingGlowFor(plot, color),
                      fillTo: (plot) => plot.scales.y.min ?? 0,
                  },
            ...(hasPeakMarkers ? [peakMarkerSeriesFor(color)] : []),
            ...(isShownAsBand ? [bandEdgeFor(color), bandEdgeFor(color)] : []),
        ],
        ...(isShownAsBand && {
            bands: [
                { series: bandSeriesAfter(hasPeakMarkers), fill: `${color}33` },
            ],
        }),
    }
}

function bandEdgeFor(color: string): uPlot.Series {
    return { stroke: `${color}55`, width: 1, points: { show: false } }
}

function bandSeriesAfter(hasPeakMarkers: boolean): uPlot.Band.Bounds {
    const maxSeries = hasPeakMarkers ? 3 : 2
    return [maxSeries, maxSeries + 1]
}

const leftSide = 3
const yAxisWidth = 54
const yAxisLabelSize = 14
const yPadding = 6
const numYBarsByPreference = [4, 3]
const maxYTickLabelLength = 7

const axisLabelGap = 6
const xAxisHeight = 14 + axisLabelGap
const minXIntervals = 4
const roundXTickSeconds = [
    1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400,
]

const axisLabelFontAt = (pxRatio: number) =>
    `${10 * pxRatio}px ui-monospace, "SF Mono", Menlo, monospace`

const axisLook: uPlot.Axis = {
    stroke: '#5f6878',
    font: axisLabelFontAt(1),
    ticks: { show: false },
    grid: { width: 1, stroke: 'rgba(255, 255, 255, 0.06)' },
}

const occurrenceStripWidth = 4
const occurrenceStripGap = 2

const yAxis: uPlot.Axis = {
    ...axisLook,
    side: leftSide,
    size: yAxisWidth,
    labelSize: yAxisLabelSize,
    labelGap: 0,
    labelFont: axisLabelFontAt(1),
    gap: occurrenceStripGap + occurrenceStripWidth + axisLabelGap,
    splits: (_, __, min, max) => tightestYBarsCovering(min, max),
    values: (_, ticks) => ticks.map(yTickLabelFor),
}

const unlabeledXAxis: uPlot.Axis = {
    ...axisLook,
    size: 0,
    splits: (_, __, min, max) => roundXTicksBackFrom(max, min),
    values: () => [],
}

const labeledXAxis: uPlot.Axis = {
    ...unlabeledXAxis,
    size: xAxisHeight,
    gap: axisLabelGap,
    values: (plot, ticks) =>
        ticks.map((tick) => xTickLabelFor(plot.scales.x.max! - tick)),
}

function shownUnitOf(unit: string | undefined) {
    const trimmed = unit?.trim() ?? ''
    return trimmed === 'N/A' ? '' : trimmed
}

function plotHeightFor(
    height: number,
    labeling: { labelsTime: boolean; labelsBandPowerWindow: boolean }
) {
    return (
        height +
        (labeling.labelsTime ? xAxisHeight : 0) +
        (labeling.labelsBandPowerWindow ? bandPowerWindowLabelHeight : 0)
    )
}

function roundXTicksBackFrom(latest: number, earliest: number) {
    const shownSeconds = latest - earliest

    if (!(shownSeconds > 0)) {
        return []
    }

    const tickSeconds = roundXTickSecondsFor(shownSeconds)
    const numTicks = Math.floor(shownSeconds / tickSeconds + floatTolerance)

    return Array.from(
        { length: numTicks },
        (_, i) => latest - (numTicks - i) * tickSeconds
    )
}

function roundXTickSecondsFor(shownSeconds: number) {
    const longestAllowed = shownSeconds / minXIntervals + floatTolerance

    const longestRound = [...roundXTickSeconds]
        .reverse()
        .find((seconds) => seconds <= longestAllowed)

    return longestRound ?? roundFractionAtMost(longestAllowed)
}

function roundFractionAtMost(seconds: number) {
    const unit = 10 ** Math.floor(Math.log10(seconds))
    const mantissa = [5, 2, 1].find((mantissa) => mantissa * unit <= seconds)!

    return mantissa * unit
}

function xTickLabelFor(secondsAgo: number) {
    return `-${windowLabelFor(Math.round(secondsAgo * 1000) / 1000)}`
}

const latestYRangeByPlot = new WeakMap<uPlot, YRange>()

function yRangeFor(plot: uPlot, visible: VisibleExtremes, limits: YLimits) {
    const latest = latestYRangeByPlot.get(plot)
    const hasVisibleData =
        Number.isFinite(visible.min) && Number.isFinite(visible.max)

    if (!hasVisibleData && latest) {
        return latest
    }

    const bars = hasVisibleData
        ? tightestYBarsCovering(visible.min!, visible.max!)
        : tightestYBarsCovering(
              limits.min ?? limits.max ?? 0,
              limits.max ?? limits.min ?? 0
          )

    const range = withinYLimits([bars[0], bars[bars.length - 1]], limits)
    latestYRangeByPlot.set(plot, range)

    return range
}

function withinYLimits([low, high]: YRange, limits: YLimits): YRange {
    const { min = -Infinity, max = Infinity } = limits
    const span = high - low

    const shiftedHigh = Math.min(Math.max(high, min + span), max)
    const shiftedLow = Math.max(shiftedHigh - span, min)

    return [shiftedLow, shiftedHigh]
}

interface VisibleExtremes {
    min: number | null
    max: number | null
}

type YRange = [number, number]

function tightestYBarsCovering(min: number, max: number) {
    const spanOf = (bars: number[]) => bars[bars.length - 1] - bars[0]

    return numYBarsByPreference
        .map((numBars) => yBarsCovering(min, max, numBars))
        .reduce((tightest, bars) =>
            spanOf(bars) < spanOf(tightest) * (1 - floatTolerance)
                ? bars
                : tightest
        )
}

function yBarsCovering(min: number, max: number, numBars: number) {
    const span = max > min ? max - min : Math.abs(min) || 1
    const reachesMax = (bars: number[]) =>
        bars[numBars - 1] >= max - span * floatTolerance

    let exponent = Math.floor(Math.log10(span / (numBars - 1)))

    for (;;) {
        for (const mantissa of [1, 2, 5]) {
            const bars = yBarsFrom(min, mantissa, exponent, numBars)

            if (reachesMax(bars)) {
                return bars
            }
        }

        exponent++
    }
}

function yBarsFrom(
    min: number,
    mantissa: number,
    exponent: number,
    numBars: number
) {
    const unit = 10 ** Math.abs(exponent)
    const inUnits = (value: number) =>
        exponent >= 0 ? value / unit : value * unit
    const fromUnits = (units: number) =>
        exponent >= 0 ? units * unit : units / unit

    const lowest =
        Math.floor(inUnits(min) / mantissa + floatTolerance) * mantissa

    return Array.from(
        { length: numBars },
        (_, bar) => fromUnits(lowest + bar * mantissa) + 0
    )
}

const floatTolerance = 1e-9

function yTickLabelFor(value: number) {
    const plain = String(value)

    return plain.length <= maxYTickLabelLength
        ? plain
        : shortestFittingExponentFor(value)
}

function shortestFittingExponentFor(value: number) {
    const mostPreciseFirst = [2, 1, 0].map((digits) =>
        value.toExponential(digits)
    )

    return (
        mostPreciseFirst.find((label) => label.length <= maxYTickLabelLength) ??
        mostPreciseFirst[2]
    )
}

function peakMarkerSeriesFor(color: string): uPlot.Series {
    return {
        stroke: `${color}66`,
        width: 1,
        dash: [3, 3],
        paths: verticalLinesAtPeaks,
        points: {
            show: true,
            size: 9,
            width: 2,
            fill: color,
            stroke: '#10141b',
        },
    }
}

function verticalLinesAtPeaks(
    plot: uPlot,
    seriesIdx: number,
    firstIdx: number,
    lastIdx: number
) {
    const lines = new Path2D()
    const { top, height } = plot.bbox
    const [timestamps] = plot.data
    const peakValues = plot.data[seriesIdx]

    for (let i = firstIdx; i <= lastIdx; i++) {
        if (peakValues[i] != null) {
            const x = plot.valToPos(timestamps[i], 'x', true)
            lines.moveTo(x, top)
            lines.lineTo(x, top + height)
        }
    }

    return { stroke: lines }
}

function fadingGlowFor(plot: uPlot, hexColor: string) {
    const { top, height } = plot.bbox
    const gradient = plot.ctx.createLinearGradient(0, top, 0, top + height)

    gradient.addColorStop(0, `${hexColor}33`)
    gradient.addColorStop(1, `${hexColor}00`)

    return gradient
}

const timeMarkerColor = '#e6e9ef'
const timeMarkerLabelPadding = 4

function drawTimeMarker(
    plot: uPlot,
    markedTimestamp: number | undefined,
    labeling: { labelsTime: boolean; sessionStartTimestamp: number }
) {
    if (markedTimestamp === undefined) {
        return
    }

    const { ctx, bbox } = plot
    const x = plot.valToPos(markedTimestamp, 'x', true)

    if (!(x >= bbox.left && x <= bbox.left + bbox.width)) {
        return
    }

    ctx.save()

    ctx.strokeStyle = timeMarkerColor
    ctx.lineWidth = uPlot.pxRatio
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.moveTo(x, bbox.top)
    ctx.lineTo(x, bbox.top + bbox.height)
    ctx.stroke()

    if (labeling.labelsTime) {
        drawTimeMarkerLabel(
            plot,
            x,
            timeMarkerLabelFor(markedTimestamp - labeling.sessionStartTimestamp)
        )
    }

    ctx.restore()
}

function drawTimeMarkerLabel(plot: uPlot, x: number, label: string) {
    const { ctx, bbox } = plot
    const padding = timeMarkerLabelPadding * uPlot.pxRatio
    const top = bbox.top + bbox.height + (axisLabelGap / 2) * uPlot.pxRatio
    const height = (xAxisHeight - axisLabelGap / 2) * uPlot.pxRatio

    ctx.font = axisLabelFontAt(uPlot.pxRatio)
    const width = ctx.measureText(label).width + padding * 2

    ctx.fillStyle = timeMarkerColor
    ctx.fillRect(x - width / 2, top, width, height)

    ctx.fillStyle = '#10141b'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, x, top + height / 2)
}

function timeMarkerLabelFor(secondsSinceSessionStart: number) {
    return `${secondsSinceSessionStart.toFixed(3)}s`
}

const bandPowerWindowShade = 'rgba(255, 255, 255, 0.05)'
const bandPowerWindowEdgeColor = 'rgba(255, 255, 255, 0.35)'
const bandPowerWindowLabelColor = '#8b93a7'
const bandPowerWindowLabelPadding = 4
const bandPowerWindowLabelHeight = 14

function drawBandPowerWindow(plot: uPlot, window: BandPowerWindow | undefined) {
    if (!window) {
        return
    }

    const { ctx, bbox } = plot
    const shownRight = bbox.left + bbox.width
    const startX = plot.valToPos(window.start, 'x', true)
    const left = Math.max(startX, bbox.left)
    const right = Math.min(plot.valToPos(window.end, 'x', true), shownRight)

    if (!(right > left)) {
        return
    }

    ctx.save()

    ctx.fillStyle = bandPowerWindowShade
    ctx.fillRect(left, bbox.top, right - left, bbox.height)

    if (startX >= bbox.left) {
        ctx.strokeStyle = bandPowerWindowEdgeColor
        ctx.lineWidth = uPlot.pxRatio
        ctx.setLineDash([4 * uPlot.pxRatio, 3 * uPlot.pxRatio])
        ctx.beginPath()
        ctx.moveTo(startX, bbox.top)
        ctx.lineTo(startX, bbox.top + bbox.height)
        ctx.stroke()
    }

    if (window.label) {
        const padding = bandPowerWindowLabelPadding * uPlot.pxRatio

        ctx.font = axisLabelFontAt(uPlot.pxRatio)
        ctx.fillStyle = bandPowerWindowLabelColor
        ctx.textAlign = 'left'
        ctx.textBaseline = 'bottom'

        const labelWidth = ctx.measureText(window.label).width
        const x = Math.max(
            bbox.left,
            Math.min(left + padding, shownRight - labelWidth)
        )

        ctx.fillText(window.label, x, bbox.top - padding)
    }

    ctx.restore()
}

const faintestOccurrenceOpacity = 0.15
const maxOccurrenceBins = 256

interface ValueOccurrences {
    binWidth: number
    lowestBin: number
    highestBin: number
    countsByBin: Map<number, number>
}

function noOccurrences(): ValueOccurrences {
    return {
        binWidth: 0,
        lowestBin: Infinity,
        highestBin: -Infinity,
        countsByBin: new Map(),
    }
}

function countOccurrence(occurrences: ValueOccurrences, value: number) {
    if (!Number.isFinite(value)) {
        return
    }

    if (occurrences.binWidth === 0) {
        occurrences.binWidth = finestBinWidthFor(value)
    }

    const bin = Math.floor(value / occurrences.binWidth)
    const { countsByBin } = occurrences

    countsByBin.set(bin, (countsByBin.get(bin) ?? 0) + 1)
    occurrences.lowestBin = Math.min(occurrences.lowestBin, bin)
    occurrences.highestBin = Math.max(occurrences.highestBin, bin)

    while (
        occurrences.highestBin - occurrences.lowestBin >=
        maxOccurrenceBins
    ) {
        mergeNeighboringBins(occurrences)
    }
}

function finestBinWidthFor(value: number) {
    return 2 ** (Math.floor(Math.log2(Math.abs(value) || 1)) - 20)
}

function mergeNeighboringBins(occurrences: ValueOccurrences) {
    const merged = new Map<number, number>()

    for (const [bin, count] of occurrences.countsByBin) {
        const mergedBin = Math.floor(bin / 2)
        merged.set(mergedBin, (merged.get(mergedBin) ?? 0) + count)
    }

    occurrences.binWidth *= 2
    occurrences.lowestBin = Math.floor(occurrences.lowestBin / 2)
    occurrences.highestBin = Math.floor(occurrences.highestBin / 2)
    occurrences.countsByBin = merged
}

function drawOccurrenceStrip(
    plot: uPlot,
    occurrences: ValueOccurrences | undefined,
    color: string
) {
    const { ctx, bbox } = plot
    const countsByRow = occurrenceCountsByPixelRow(plot, occurrences)
    const highestCount = Math.max(...countsByRow)

    const width = occurrenceStripWidth * uPlot.pxRatio
    const left = bbox.left - occurrenceStripGap * uPlot.pxRatio - width

    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)'
    ctx.fillRect(left, bbox.top, width, countsByRow.length)

    ctx.fillStyle = color

    countsByRow.forEach((count, row) => {
        if (count > 0) {
            ctx.globalAlpha =
                faintestOccurrenceOpacity +
                (1 - faintestOccurrenceOpacity) * (count / highestCount)
            ctx.fillRect(left, bbox.top + row, width, 1)
        }
    })

    ctx.globalAlpha = 1
}

function occurrenceCountsByPixelRow(
    plot: uPlot,
    occurrences: ValueOccurrences | undefined
) {
    const { top, height } = plot.bbox
    const countsByRow: number[] = new Array(Math.round(height)).fill(0)

    if (!occurrences) {
        return countsByRow
    }

    const { binWidth, countsByBin } = occurrences
    const rowOf = (value: number) => plot.valToPos(value, 'y', true) - top

    for (const [bin, count] of countsByBin) {
        const firstRow = Math.floor(rowOf((bin + 1) * binWidth))
        const lastRow = Math.max(firstRow, Math.ceil(rowOf(bin * binWidth)) - 1)
        const countPerRow = count / (lastRow - firstRow + 1)

        for (let row = firstRow; row <= lastRow; row++) {
            if (row >= 0 && row < countsByRow.length) {
                countsByRow[row] += countPerRow
            }
        }
    }

    return countsByRow
}

interface ReceivedSpan {
    first: number
    latest: number
}

function heartRateStatusFor(
    peakTimestampsByChannel: Set<number>[],
    windowSeconds: number,
    received: ReceivedSpan
) {
    const countdown = countdownUntilReady(windowSeconds, received)

    if (countdown) {
        return countdown
    }

    const beatsPerMinute = beatsPerMinuteFor(
        peakTimestampsByChannel,
        received.latest - windowSeconds
    )

    return `${beatsPerMinute ?? '--'} bpm`
}

function hrvStatusFor(
    hrvMilliseconds: number | undefined,
    thresholds: {
        reliableAfterSeconds: number
        provisionalAfterSeconds?: number
    },
    received: ReceivedSpan
) {
    const { reliableAfterSeconds, provisionalAfterSeconds } = thresholds

    const countdown = countdownUntilReady(
        provisionalAfterSeconds ?? reliableAfterSeconds,
        received
    )

    if (countdown) {
        return {
            value: countdown,
            note:
                provisionalAfterSeconds !== undefined
                    ? '(unreliable)'
                    : undefined,
        }
    }

    const secondsUntilReliable = secondsUntil(reliableAfterSeconds, received)

    return {
        value: `${hrvMilliseconds ?? '--'} ms`,
        note:
            secondsUntilReliable > 0
                ? `(unreliable, reliable in ${durationLabelFor(secondsUntilReliable)})`
                : '(reliable)',
    }
}

function countdownUntilReady(windowSeconds: number, received: ReceivedSpan) {
    const seconds = secondsUntil(windowSeconds, received)
    return seconds > 0 ? `Ready in ${durationLabelFor(seconds)}` : undefined
}

function secondsUntil(windowSeconds: number, received: ReceivedSpan) {
    return Math.ceil(windowSeconds - (received.latest - received.first))
}

const beatSettlingSeconds = 1
const peakSettlingSeconds = 4
const secondsDetectedBeforeUnsettledBeats = 8
const minSecondsBetweenBeats = 0.25
const plausibleSecondsBetweenBeats = { min: 0.3, max: 2 }
const maxDeviationFromRecentBeats = 0.2
const numRecentBeatsCompared = 5

function withNewlySettledBeats(
    earlier: SettledBeats | undefined,
    detected: Set<number>,
    span: { earliest: number; latest: number }
): SettledBeats {
    const continued =
        earlier && span.latest >= earlier.latest
            ? earlier
            : { settled: [], settledUntil: -Infinity, latest: -Infinity }

    const settleBefore = span.latest - peakSettlingSeconds
    const detectedInOrder = [...detected].sort((a, b) => a - b)
    const settled = [...continued.settled]

    for (const beat of detectedInOrder) {
        if (
            beat > continued.settledUntil - minSecondsBetweenBeats &&
            beat <= settleBefore &&
            !isRightAfterLastOf(settled, beat)
        ) {
            settled.push(beat)
        }
    }

    const kept = settled.filter((beat) => beat >= span.earliest)
    const settledUntil = Math.max(continued.settledUntil, settleBefore)

    const unsettled = detectedInOrder.filter(
        (beat) => beat > settledUntil && !isRightAfterLastOf(kept, beat)
    )

    return {
        settled: kept,
        settledUntil,
        latest: span.latest,
        peakTimestamps: new Set([...kept, ...unsettled]),
    }
}

function isRightAfterLastOf(beats: number[], beat: number) {
    const last = beats[beats.length - 1]
    return last !== undefined && Math.abs(beat - last) < minSecondsBetweenBeats
}

interface DetectedPeaks {
    peakFinder: PeakFinder
    peakTimestampsByChannel: Set<number>[]
}

interface SettledBeats {
    settled: number[]
    settledUntil: number
    latest: number
    peakTimestamps?: Set<number>
}

function withSettledBeats(
    beats: number[],
    detected: Set<number>,
    span: { earliest: number; latest: number }
) {
    const kept = beats.filter((beat) => beat >= span.earliest)

    const settled = [...detected]
        .filter((beat) => beat >= span.earliest && beat <= span.latest)
        .sort((a, b) => a - b)

    for (const beat of settled) {
        const previous = kept[kept.length - 1]

        if (
            previous === undefined ||
            beat - previous >= minSecondsBetweenBeats
        ) {
            kept.push(beat)
        }
    }

    return kept
}

function rmssdMillisecondsFor(beatsByChannel: number[][]) {
    const rmssdOfEachChannel = beatsByChannel
        .map(rmssdSecondsFor)
        .filter((rmssd) => rmssd !== undefined)

    return rmssdOfEachChannel.length > 0
        ? Math.round(meanOf(rmssdOfEachChannel) * 1000)
        : undefined
}

function rmssdSecondsFor(beats: number[]) {
    const intervals = beats.slice(1).map((beat, i) => beat - beats[i])
    const isNormal = normalIntervalFlagsFor(intervals)

    const squaredSuccessiveDifferences = intervals
        .slice(1)
        .flatMap((interval, i) =>
            isNormal[i] && isNormal[i + 1]
                ? [(interval - intervals[i]) ** 2]
                : []
        )

    return squaredSuccessiveDifferences.length > 0
        ? Math.sqrt(meanOf(squaredSuccessiveDifferences))
        : undefined
}

function normalIntervalFlagsFor(intervals: number[]) {
    const { min, max } = plausibleSecondsBetweenBeats
    const recentPlausible: number[] = []

    return intervals.map((interval) => {
        if (interval < min || interval > max) {
            return false
        }

        const typical =
            recentPlausible.length > 0
                ? medianOfSorted([...recentPlausible].sort((a, b) => a - b))
                : interval

        recentPlausible.push(interval)

        if (recentPlausible.length > numRecentBeatsCompared) {
            recentPlausible.shift()
        }

        return (
            Math.abs(interval - typical) / typical <=
            maxDeviationFromRecentBeats
        )
    })
}

function beatsPerMinuteFor(
    peakTimestampsByChannel: Set<number>[],
    earliestTimestamp: number
) {
    const secondsBetweenBeats = peakTimestampsByChannel
        .flatMap((peakTimestamps) => {
            const recent = [...peakTimestamps]
                .filter((timestamp) => timestamp >= earliestTimestamp)
                .sort((a, b) => a - b)

            return recent.slice(1).map((timestamp, i) => timestamp - recent[i])
        })
        .sort((a, b) => a - b)

    return secondsBetweenBeats.length > 0
        ? Math.round(60 / medianOfSorted(secondsBetweenBeats))
        : undefined
}

function medianOfSorted(values: number[]) {
    const middle = Math.floor(values.length / 2)

    return values.length % 2 === 1
        ? values[middle]
        : (values[middle - 1] + values[middle]) / 2
}

function peakTimestampsWithin(peakTimestamps: number[], timestamps: Values) {
    const first = timestamps[0]
    const latest = timestamps[timestamps.length - 1]

    return new Set(
        peakTimestamps.filter(
            (timestamp) => timestamp >= first && timestamp <= latest
        )
    )
}

function averageBandPowersOf(powersByChannel: (number[] | undefined)[]) {
    const known = powersByChannel.filter((powers) => powers !== undefined)

    return known.length > 0
        ? frequencyBands.map((_, band) =>
              meanOf(known.map((powers) => powers[band]))
          )
        : undefined
}

const numHalfOverlappingSegments = 3
const minShareOfWindowReceived = 0.5

function relativeBandPowersFor(
    values: number[],
    timestamps: Values,
    options: BandPowerOptions & { windowEnd: number }
) {
    const { sampleRate, windowSeconds, windowEnd } = options
    const windowStart = windowEnd - windowSeconds

    if (!(timestamps[0] <= windowStart)) {
        return undefined
    }

    const inWindow = values.slice(firstIndexAfter(timestamps, windowStart))

    if (
        inWindow.length <
        windowSeconds * sampleRate * minShareOfWindowReceived
    ) {
        return undefined
    }

    const spectrum = summedSegmentPowerSpectrumFor(inWindow)
    const hzPerBin = sampleRate / spectrum.length

    const powers = frequencyBands.map((band) =>
        sumOf(
            spectrum.slice(
                Math.ceil(band.minHz / hzPerBin),
                Math.min(Math.ceil(band.maxHz / hzPerBin), spectrum.length / 2)
            )
        )
    )

    const totalPower = sumOf(powers)

    return totalPower > 0
        ? powers.map((power) => power / totalPower)
        : undefined
}

function summedSegmentPowerSpectrumFor(values: number[]) {
    const hop = Math.floor(values.length / (numHalfOverlappingSegments + 1))
    const segmentLength = hop * 2
    const fftLength = 2 ** Math.ceil(Math.log2(segmentLength))

    const fft = fftsByLength.get(fftLength) ?? createFft({ radix: fftLength })
    fftsByLength.set(fftLength, fft)

    const spectrum: number[] = new Array(fftLength).fill(0)
    const padded: number[] = new Array(fftLength).fill(0)

    for (let start = 0; start + segmentLength <= values.length; start += hop) {
        let sum = 0

        for (let i = 0; i < segmentLength; i++) {
            sum += values[start + i]
        }

        const mean = sum / segmentLength

        for (let i = 0; i < segmentLength; i++) {
            padded[i] =
                (values[start + i] - mean) * hannWeightAt(i, segmentLength)
        }

        const { real, imaginary } = fft.forward(padded)

        for (let bin = 0; bin < fftLength; bin++) {
            spectrum[bin] += real[bin] ** 2 + imaginary[bin] ** 2
        }
    }

    return spectrum
}

const fftsByLength = new Map<number, ReturnType<typeof createFft>>()

function hannWeightAt(index: number, length: number) {
    return 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / length)
}

function durationLabelFor(seconds: number) {
    return seconds < 60
        ? `${seconds}s`
        : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function lastIndexAtOrBefore(timestamps: Values, timestamp: number) {
    return Math.max(0, firstIndexAfter(timestamps, timestamp) - 1)
}

function firstIndexAfter(timestamps: Values, timestamp: number) {
    let index = timestamps.length

    while (index > 0 && timestamps[index - 1] > timestamp) {
        index--
    }

    return index
}

function meanOf(values: number[]) {
    return sumOf(values) / values.length
}

function sumOf(values: number[]) {
    return values.reduce((sum, value) => sum + value, 0)
}

export let createPeakFinder: PeakFinderFactory = findPeaksInThisThread

export function setPeakFinderFactory(factory: PeakFinderFactory) {
    createPeakFinder = factory
}

export let IntersectionObserverComponent:
    typeof IntersectionObserver | undefined = globalThis.IntersectionObserver

export function setIntersectionObserverComponent(
    component: typeof IntersectionObserver
) {
    IntersectionObserverComponent = component
}
