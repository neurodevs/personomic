import { test, assert } from '@neurodevs/node-tdd'
import { render, screen } from '@testing-library/react'

import { PlannedEvent } from '../../../ui/components/PlannedEvents'
import { Block, Phase } from '../../../ui/components/ProtocolPhases'
import ProtocolTimeline from '../../../ui/components/ProtocolTimeline'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class ProtocolTimelineTest extends AbstractPackageTest {
    @test()
    protected static async showsNothingWithoutPhases() {
        render(<ProtocolTimeline phases={[]} />)

        assert.isNull(
            screen.queryByRole('region', { name: 'Timeline' }),
            'Showed a timeline without phases!'
        )
    }

    @test()
    protected static async placesPhasesAlongTheTimeAxis() {
        this.render([
            this.phase('pre-baseline', { durationMs: 300000 }),
            this.phase('post-baseline', { durationMs: 300000 }),
        ])

        assert.isEqualDeep(
            this.spansIn('Phases'),
            [
                ['pre-baseline', '0%', '50%', 'certain'],
                ['post-baseline', '50%', '50%', 'certain'],
            ],
            'Did not place the phases along the time axis!'
        )
    }

    @test()
    protected static async marksTheAxisInRoundSteps() {
        this.render([this.phase('baseline', { durationMs: 600000 })])

        assert.isEqualDeep(
            this.ticks,
            [
                ['0:00', '0%'],
                ['2:00', '20%'],
                ['4:00', '40%'],
                ['6:00', '60%'],
                ['8:00', '80%'],
                ['10:00', '100%'],
            ],
            'Did not mark the axis in round steps!'
        )
    }

    @test()
    protected static async laysOutBlocksAndTrialsWithGaps() {
        this.render([
            this.phase('holds', {
                blocks: [
                    this.block('holds', {
                        trial: [
                            this.event('hold', {
                                end: {
                                    kind: 'duration',
                                    length: { column: 'hold-s' },
                                },
                            }),
                        ],
                        conditions: {
                            columns: ['hold-s'],
                            rows: [['10'], ['30']],
                        },
                        trialOrder: 'fixed',
                        gap: { minMs: 10000, meanMs: 0, maxMs: 10000 },
                    }),
                ],
            }),
        ])

        assert.isEqualDeep(
            {
                blocks: this.spansIn('Blocks'),
                trials: this.spansIn('Trials'),
            },
            {
                blocks: [['holds', '0%', '100%', 'certain']],
                trials: [
                    ['trial 1', '0%', '20%', 'certain'],
                    ['trial 2', '40%', '60%', 'certain'],
                ],
            },
            'Did not lay out the blocks and trials with gaps!'
        )
    }

    @test()
    protected static async averagesShuffledTrials() {
        this.render([
            this.phase('holds', {
                blocks: [
                    this.block('holds', {
                        trial: [
                            this.event('hold', {
                                end: {
                                    kind: 'duration',
                                    length: { column: 'hold-s' },
                                },
                            }),
                        ],
                        conditions: {
                            columns: ['hold-s'],
                            rows: [['10'], ['30']],
                        },
                        trialOrder: 'shuffled',
                    }),
                ],
            }),
        ])

        assert.isEqualDeep(
            this.spansIn('Trials').map(([, left, width]) => [left, width]),
            [
                ['0%', '50%'],
                ['50%', '50%'],
            ],
            'Did not average the shuffled trials!'
        )
    }

    @test()
    protected static async leavesOutAnEventsRow() {
        this.render([this.phase('intro', { events: [this.event('rest')] })])

        assert.isEqualDeep(
            [...this.timeline.querySelectorAll('[role="group"]')].map((lane) =>
                lane.getAttribute('aria-label')
            ),
            ['Phases'],
            'Did not leave out an events row!'
        )
    }

    @test()
    protected static async takesTheLeastCertainTimeOfTheEventsWithin() {
        this.render([
            this.phase('rest', {
                events: [
                    this.event('rest', {
                        end: { kind: 'duration', length: { ms: 10000 } },
                    }),
                ],
            }),
            this.phase('stroking', {
                events: [this.stroke],
            }),
            this.phase('checking', {
                events: [this.stroke, this.positionCheck],
            }),
        ])

        assert.isEqualDeep(
            this.spansIn('Phases').map(([name, , , certainty]) => [
                name,
                certainty,
            ]),
            [
                ['rest', 'certain'],
                ['stroking', 'latency'],
                ['checking', 'person'],
            ],
            'Did not take the least certain time of the events within!'
        )
    }

    @test()
    protected static async treatsSpokenAndPlayedEventsAsLatent() {
        this.render([
            this.phase('greeting', {
                events: [
                    this.event('greeting', {
                        action: { kind: 'cue', text: 'Hello' },
                        end: { kind: 'duration', length: { ms: 5000 } },
                    }),
                ],
            }),
            this.phase('tone', {
                events: [
                    this.event('tone', {
                        action: { kind: 'audio', file: 'tone.wav' },
                        end: { kind: 'duration', length: { ms: 5000 } },
                    }),
                ],
            }),
        ])

        assert.isEqualDeep(
            this.spansIn('Phases').map(([, , , certainty]) => certainty),
            ['latency', 'latency'],
            'Did not treat spoken and played events as latent!'
        )
    }

    @test()
    protected static async estimatesAxisTimesAfterAnUncertainEnd() {
        this.render([
            this.phase('setup', {
                events: [
                    this.event('ready', { end: { kind: 'experimenter' } }),
                ],
            }),
            this.phase('baseline', { durationMs: 600000 }),
        ])

        assert.isEqualDeep(
            this.ticks.map(([label]) => label),
            ['0:00', '~2:00', '~4:00', '~6:00', '~8:00', '≥10:00'],
            'Did not estimate the axis times after an uncertain end!'
        )
    }

    @test()
    protected static async keepsAxisTimesExactAfterTimedCommands() {
        this.render([
            this.phase('stroking', {
                events: [
                    this.event('stroke', {
                        action: { kind: 'arm', command: 'stroke' },
                        end: { kind: 'duration', length: { ms: 600000 } },
                    }),
                ],
            }),
        ])

        assert.isFalse(
            this.ticks.some(([label]) => label.startsWith('~')),
            'Estimated the axis times after a timed command!'
        )
    }

    @test()
    protected static async namesWhatMakesEachSpanUncertainOnHover() {
        this.render([
            this.phase('ready', { durationMs: 60000 }),
            this.phase('checking', {
                events: [this.stroke, this.positionCheck, this.stroke],
            }),
        ])

        assert.isEqualDeep(
            this.spanElementsIn('Phases').map((span) =>
                span.getAttribute('title')
            ),
            [
                'ready · 0:00 – 1:00 · clock-timed',
                'checking · 1:00 – ≥1:10 · arm command latency, waits for a person',
            ],
            'Did not name what makes each span uncertain on hover!'
        )
    }

    @test()
    protected static async namesEachReasonOnce() {
        this.render([
            this.phase('greeting', {
                events: [
                    this.event('hello', {
                        action: { kind: 'cue', text: 'Hello' },
                    }),
                    this.event('welcome', {
                        action: { kind: 'cue', text: 'Welcome' },
                        end: { kind: 'duration', length: { ms: 5000 } },
                    }),
                ],
            }),
        ])

        assert.isEqualDeep(
            this.spanElementsIn('Phases').map(
                (span) => span.getAttribute('title')?.split(' · ')[2]
            ),
            ['speech latency, estimated speech length'],
            'Did not name each reason once!'
        )
    }

    @test()
    protected static async hidesLabelsTooWideForTheirSpans() {
        this.render([
            this.phase('holds', {
                blocks: [
                    this.block('blink', { trial: [this.lasting(1000)] }),
                    this.block('rest', { trial: [this.lasting(99000)] }),
                ],
            }),
        ])

        assert.isEqualDeep(
            this.spanElementsIn('Blocks').map((span) =>
                span.classList.contains('timeline__span--narrow')
            ),
            [true, false],
            'Did not hide the labels too wide for their spans!'
        )
    }

    @test()
    protected static async keepsNarrowPhaseNamesWhole() {
        this.render([
            this.phase('blink', { durationMs: 1000 }),
            this.phase('rest', { durationMs: 99000 }),
        ])

        assert.isEqualDeep(
            this.spanElementsIn('Phases').map((span) =>
                span.classList.contains('timeline__span--narrow')
            ),
            [false, false],
            'Did not keep the narrow phase names whole!'
        )
    }

    @test()
    protected static async marksPhaseBoundariesOnTheAxis() {
        this.render([
            this.phase('pre-baseline', { durationMs: 300000 }),
            this.phase('rest', { durationMs: 600000 }),
        ])

        assert.isEqualDeep(
            {
                ticks: this.ticks.map(([label]) => label),
                boundaries: this.boundaryTicks,
            },
            {
                ticks: [
                    '0:00',
                    '2:00',
                    '5:00',
                    '8:00',
                    '10:00',
                    '12:00',
                    '15:00',
                ],
                boundaries: ['0:00', '5:00', '15:00'],
            },
            'Did not mark the phase boundaries on the axis!'
        )
    }

    @test()
    protected static async turnsCloseTimesAwayFromEachOther() {
        this.render([
            this.phase('pre-baseline', { durationMs: 300000 }),
            this.phase('interventions', { durationMs: 4200000 }),
            this.phase('post-baseline', { durationMs: 300000 }),
        ])

        const alignments = new Map(
            [
                ...this.timeline.querySelectorAll('.timeline__tick--boundary'),
            ].map((tick) => [
                tick.textContent,
                ['start', 'end'].find((side) =>
                    tick.classList.contains(`timeline__tick--${side}`)
                ) ?? 'center',
            ])
        )

        assert.isEqualDeep(
            Object.fromEntries(alignments),
            {
                '0:00': 'start',
                '5:00': 'start',
                '1:15:00': 'end',
                '1:20:00': 'end',
            },
            'Did not turn close times away from each other!'
        )
    }

    private static get boundaryTicks() {
        return [
            ...this.timeline.querySelectorAll('.timeline__tick--boundary'),
        ].map((tick) => tick.textContent)
    }

    private static lasting(ms: number) {
        return this.event('hold', {
            end: { kind: 'duration', length: { ms } },
        })
    }

    private static readonly stroke = this.event('stroke', {
        action: { kind: 'arm', command: 'stroke' },
        end: { kind: 'duration', length: { ms: 10000 } },
    })

    private static readonly positionCheck = this.event('position-check', {
        end: { kind: 'experimenter' },
    })

    private static render(phases: Phase[]) {
        render(<ProtocolTimeline phases={phases} />)
    }

    private static get timeline() {
        return screen.getByRole('region', { name: 'Timeline' })
    }

    private static spanElementsIn(lane: string) {
        const row = this.timeline.querySelector(`[aria-label="${lane}"]`)
        return [...(row?.querySelectorAll('.timeline__span') ?? [])]
    }

    private static spansIn(lane: string) {
        return this.spanElementsIn(lane).map((span) => {
            const { left, width } = (span as HTMLElement).style
            const certainty = ['certain', 'latency', 'person'].find(
                (kind) =>
                    span.classList.contains(`timeline__span--${kind}`) || false
            )
            return [span.textContent ?? '', left, width, certainty ?? '']
        })
    }

    private static get ticks() {
        return [...this.timeline.querySelectorAll('.timeline__tick')].map(
            (tick) => [tick.textContent ?? '', (tick as HTMLElement).style.left]
        )
    }

    private static phase(name: string, change: PhaseChange = {}): Phase {
        const { events = [], blocks = [], ...rest } = change

        return {
            name,
            durationMs: 0,
            items: [
                ...events.map((event) => ({ event })),
                ...blocks.map((block) => ({ block })),
            ],
            blockOrder: 'fixed',
            ...rest,
        }
    }

    private static block(name: string, change: Partial<Block> = {}): Block {
        return {
            name,
            setup: [],
            trial: [],
            teardown: [],
            conditions: { columns: [], rows: [] },
            repetitions: 1,
            trialOrder: 'shuffled',
            gap: { minMs: 0, meanMs: 0, maxMs: 0 },
            ...change,
        }
    }

    private static event(
        name: string,
        change: Partial<PlannedEvent> = {}
    ): PlannedEvent {
        return {
            name,
            action: { kind: 'marker' },
            start: { delay: { ms: 0 }, from: 'parentStart' },
            end: { kind: 'instant' },
            ...change,
        }
    }
}

interface PhaseChange extends Partial<Phase> {
    events?: PlannedEvent[]
    blocks?: Block[]
}
