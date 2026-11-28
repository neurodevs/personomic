import React, { useId } from 'react'

import {
    averageValueOf,
    clockOf,
    conditionRowsOf,
    eventTimesOf,
    exactly,
    hasShuffledBlocks,
    itemTimesOf,
    lengthOfEvents,
    lengthOfGap,
    lengthOfPhase,
    noColumns,
    secondsIn,
    sumOf,
} from './ScheduleSummary'

import type { PlannedEvent } from './PlannedEvents'
import type { Block, Conditions, Phase } from './ProtocolPhases'
import type { Time, ValueOf } from './ScheduleSummary'

export interface ProtocolTimelineProps {
    phases: Phase[]
}

const ProtocolTimeline: React.FC<ProtocolTimelineProps> = ({ phases }) => {
    const headingId = useId()

    if (phases.length === 0) {
        return null
    }

    const { lanes, events } = lanesOf(phases)
    const spans = lanes.flatMap(({ spans }) => spans)
    const totalMs = Math.max(1000, ...spans.map(({ end }) => end.ms))
    const estimatedAfterMs = Math.min(
        ...events.filter(({ shiftsLater }) => shiftsLater).map(endMsOf)
    )
    const percentOf = (ms: number) => `${(ms * 100) / totalMs}%`
    const ticks = ticksOf(
        totalMs,
        boundariesOf(lanes[0].spans),
        estimatedAfterMs
    )

    return (
        <section className="timeline" aria-labelledby={headingId}>
            <h4 id={headingId} className="phases__subheading">
                Timeline
            </h4>
            <div className="timeline__card">
                <div className="timeline__lanes">
                    {lanes
                        .filter(({ spans }) => spans.length > 0)
                        .map(({ name, spans }) => (
                            <div
                                key={name}
                                className={`timeline__lane timeline__lane--${name.toLowerCase()}`}
                                role="group"
                                aria-label={name}
                            >
                                <span className="timeline__lane-name">
                                    {name}
                                </span>
                                <div className="timeline__track">
                                    {spans.map((span, index) => (
                                        <span
                                            key={index}
                                            className={[
                                                'timeline__span',
                                                `timeline__span--${span.certainty}`,
                                                name !== 'Phases' &&
                                                    isNarrow(span, totalMs) &&
                                                    'timeline__span--narrow',
                                            ]
                                                .filter(Boolean)
                                                .join(' ')}
                                            style={{
                                                left: percentOf(span.start.ms),
                                                width: percentOf(
                                                    span.end.ms - span.start.ms
                                                ),
                                            }}
                                            title={titleOf(span)}
                                        >
                                            <span className="timeline__name">
                                                {span.label}
                                            </span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ))}
                    <div className="timeline__lane timeline__lane--axis">
                        <span className="timeline__lane-name" />
                        <div className="timeline__track">
                            {ticks.map(({ ms, label, isBoundary, side }) => (
                                <span
                                    key={ms}
                                    className={[
                                        'timeline__tick',
                                        isBoundary &&
                                            'timeline__tick--boundary',
                                        side && `timeline__tick--${side}`,
                                    ]
                                        .filter(Boolean)
                                        .join(' ')}
                                    style={{ left: percentOf(ms) }}
                                >
                                    {label}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
                <ul className="timeline__legend">
                    {certainties.map((certainty) => (
                        <li key={certainty}>
                            <span
                                className={`timeline__swatch timeline__span--${certainty}`}
                                aria-hidden="true"
                            />
                            {legendTexts[certainty]}
                        </li>
                    ))}
                    {estimatedAfterMs < Infinity && (
                        <li>
                            ~ times after a person or reported end are estimates
                        </li>
                    )}
                </ul>
            </div>
        </section>
    )
}

export default ProtocolTimeline

type Certainty = 'certain' | 'latency' | 'person'

const certainties: Certainty[] = ['certain', 'latency', 'person']

const legendTexts: Record<Certainty, string> = {
    certain: 'clock-timed',
    latency: 'sent on time, acted on after an unknown delay',
    person: 'waits for a person',
}

interface Span {
    label: string
    start: Time
    end: Time
    certainty: Certainty
    reasons: string[]
    shiftsLater?: boolean
}

interface Lane {
    name: string
    spans: Span[]
}

function lanesOf(phases: Phase[]) {
    const lanes = {
        Phases: [] as Span[],
        Blocks: [] as Span[],
        Trials: [] as Span[],
    }
    const events: Span[] = []

    let phaseStart = exactly(0)

    for (const phase of phases) {
        const phaseEnd = sumOf(phaseStart, lengthOfPhase(phase))
        const timesOf = itemTimesOf(
            phase.items,
            noColumns,
            hasShuffledBlocks(phase)
        )
        const inner = {
            Blocks: [] as Span[],
            Trials: [] as Span[],
            Events: [] as Span[],
        }

        phase.items.forEach((item, index) => {
            const { start, end } = timesOf(index)

            if ('event' in item) {
                inner.Events.push(
                    eventSpanOf(
                        item.event,
                        sumOf(phaseStart, start),
                        sumOf(phaseStart, end)
                    )
                )
                return
            }

            const block = blockSpansOf(item.block, sumOf(phaseStart, start))
            inner.Blocks.push(block.span)
            inner.Trials.push(...block.trials)
            inner.Events.push(...block.events)
        })

        lanes.Phases.push(
            rolledUp(
                phase.name || 'unnamed phase',
                phaseStart,
                phaseEnd,
                inner.Events
            )
        )
        lanes.Blocks.push(...inner.Blocks)
        lanes.Trials.push(...inner.Trials)
        events.push(...inner.Events)

        phaseStart = phaseEnd
    }

    return {
        lanes: Object.entries(lanes).map(([name, spans]): Lane => ({
            name,
            spans,
        })),
        events,
    }
}

function blockSpansOf(block: Block, blockStart: Time) {
    const { setup, trial, teardown, conditions, repetitions, trialOrder } =
        block
    const conditionRows = conditionRowsOf(conditions)
    const valuesOfTrials = Array.from(
        { length: conditionRows.length * repetitions },
        (_, index) =>
            trialOrder === 'fixed'
                ? rowValueOf(
                      conditions,
                      conditionRows[index % conditionRows.length]
                  )
                : averageValueOf(conditions)
    )

    const events = eventSpansOf(setup, blockStart, noColumns)
    const trials: Span[] = []

    let cursor = sumOf(blockStart, lengthOfEvents(setup, noColumns))

    valuesOfTrials.forEach((valueOf, index) => {
        if (index > 0) {
            cursor = sumOf(cursor, lengthOfGap(block.gap))
        }

        const trialEvents = eventSpansOf(trial, cursor, valueOf)
        const trialEnd = sumOf(cursor, lengthOfEvents(trial, valueOf))

        trials.push(
            rolledUp(`trial ${index + 1}`, cursor, trialEnd, trialEvents)
        )
        events.push(...trialEvents)
        cursor = trialEnd
    })

    events.push(...eventSpansOf(teardown, cursor, noColumns))

    const blockEnd = sumOf(cursor, lengthOfEvents(teardown, noColumns))

    return {
        span: rolledUp(
            block.name || 'unnamed block',
            blockStart,
            blockEnd,
            events
        ),
        trials,
        events,
    }
}

function rowValueOf(conditions: Conditions, row: string[]): ValueOf {
    return (column) => secondsIn(row[conditions.columns.indexOf(column)])
}

function eventSpansOf(
    events: PlannedEvent[],
    parentStart: Time,
    valueOf: ValueOf
) {
    const timesOf = eventTimesOf(events, valueOf)

    return events.map((event, index) => {
        const { start, end } = timesOf(index)

        return eventSpanOf(
            event,
            sumOf(parentStart, start),
            sumOf(parentStart, end)
        )
    })
}

function eventSpanOf(event: PlannedEvent, start: Time, end: Time): Span {
    return {
        label: event.name || 'unnamed event',
        start,
        end,
        ...certaintyOf(event),
    }
}

function certaintyOf({ action, end }: PlannedEvent) {
    const shiftsLater =
        end.kind === 'experimenter' ||
        end.kind === 'actionFinishes' ||
        (action.kind === 'cue' && end.kind === 'instant')

    if (end.kind === 'experimenter') {
        return {
            certainty: 'person' as const,
            reasons: ['waits for a person'],
            shiftsLater,
        }
    }

    const reasons = latencyReasonsOf(action.kind, end.kind)

    return {
        certainty:
            reasons.length > 0 ? ('latency' as const) : ('certain' as const),
        reasons,
        shiftsLater,
    }
}

function latencyReasonsOf(
    action: PlannedEvent['action']['kind'],
    end: PlannedEvent['end']['kind']
) {
    switch (action) {
        case 'arm':
            return ['arm command latency']
        case 'cue':
            return end === 'duration'
                ? ['speech latency']
                : ['speech latency', 'estimated speech length']
        case 'audio':
            return ['audio output latency']
        default:
            return end === 'actionFinishes' ? ['ends when reported done'] : []
    }
}

function rolledUp(label: string, start: Time, end: Time, within: Span[]): Span {
    const certainty = [...certainties]
        .reverse()
        .find((kind) => within.some((span) => span.certainty === kind))

    const reasons = [...new Set(within.flatMap(({ reasons }) => reasons))]

    return { label, start, end, certainty: certainty ?? 'certain', reasons }
}

function isNarrow({ start, end }: Span, totalMs: number) {
    return end.ms - start.ms < totalMs * narrowShare
}

const narrowShare = 0.06

function endMsOf({ end }: Span) {
    return end.ms
}

function titleOf({ label, start, end, reasons }: Span) {
    const times =
        end === start || (end.ms === start.ms && end.maxMs === start.maxMs)
            ? clockOf(start)
            : `${clockOf(start)} – ${clockOf(end)}`

    return `${label} · ${times} · ${reasons.join(', ') || 'clock-timed'}`
}

function boundariesOf(phaseSpans: Span[]) {
    const times = [phaseSpans[0].start, ...phaseSpans.map(({ end }) => end)]

    return times.filter(
        (time, index) => times.findIndex(({ ms }) => ms === time.ms) === index
    )
}

function ticksOf(
    totalMs: number,
    boundaries: Time[],
    estimatedAfterMs: number
) {
    const clearanceMs = totalMs * boundaryClearance
    const isClear = (ms: number) =>
        boundaries.every(
            (boundary) => Math.abs(boundary.ms - ms) >= clearanceMs
        )

    return [
        ...boundaries.map((boundary) => ({
            ms: boundary.ms,
            label: clockOf(boundary),
            isBoundary: true,
        })),
        ...roundTicksOf(totalMs)
            .filter(isClear)
            .map((ms) => ({
                ms,
                label: `${ms > estimatedAfterMs ? '~' : ''}${clockOf(exactly(ms))}`,
                isBoundary: false,
            })),
    ]
        .sort((tick, other) => tick.ms - other.ms)
        .map((tick, index, sorted) => {
            const before = sorted[index - 1]
            const after = sorted[index + 1]

            return {
                ...tick,
                side: !before
                    ? 'start'
                    : !after
                      ? 'end'
                      : sideOf(
                            tick.ms - before.ms < clearanceMs,
                            after.ms - tick.ms < clearanceMs
                        ),
            }
        })
}

function sideOf(isCrowdedBefore: boolean, isCrowdedAfter: boolean) {
    if (isCrowdedBefore === isCrowdedAfter) {
        return undefined
    }

    return isCrowdedBefore ? 'start' : 'end'
}

const boundaryClearance = 0.08

function roundTicksOf(totalMs: number) {
    const stepMs =
        tickStepsMs.find((step) => totalMs / step <= maxTicks) ??
        tickStepsMs[tickStepsMs.length - 1]

    return Array.from(
        { length: Math.floor(totalMs / stepMs) + 1 },
        (_, index) => index * stepMs
    )
}

const second = 1000
const minute = 60 * second

const tickStepsMs = [
    second,
    2 * second,
    5 * second,
    10 * second,
    15 * second,
    30 * second,
    minute,
    2 * minute,
    5 * minute,
    10 * minute,
    15 * minute,
    30 * minute,
    60 * minute,
]

const maxTicks = 8
