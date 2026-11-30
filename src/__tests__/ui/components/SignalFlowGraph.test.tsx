import {
    FakeLateralFlowGraph,
    lastFakeLateralFlowGraphProps,
    resetFakeLateralFlowGraphProps,
} from '@neurodevs/react-connectivity-graphs/build/exports.js'
import { test, assert } from '@neurodevs/node-tdd'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { Edge } from '@xyflow/react'
import React from 'react'

import SignalFlowGraph, {
    Flow,
    setLateralFlowGraphComponent,
} from '../../../ui/components/SignalFlowGraph'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class SignalFlowGraphTest extends AbstractPackageTest {
    protected static async beforeEach() {
        await super.beforeEach()

        setLateralFlowGraphComponent(FakeLateralFlowGraph)
        resetFakeLateralFlowGraphProps()
    }

    @test()
    protected static async showsNothingWithoutStructures() {
        render(<SignalFlowGraph flow={{ nodes: [], edges: [] }} />)

        assert.isUndefined(
            lastFakeLateralFlowGraphProps,
            'Showed a graph without structures!'
        )
    }

    @test()
    protected static async drawsTheStructuresAndConnectionsOnBothSides() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isEqualDeep(
            {
                nodes: lastFakeLateralFlowGraphProps!.nodes,
                edges: lastFakeLateralFlowGraphProps!.edges,
            },
            this.flow,
            'Did not draw the structures and connections on both sides!'
        )
    }

    @test()
    protected static async listsNoConnectionsBesideTheGraph() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isTrue(
            screen.queryByRole('list') === null,
            'Listed connections beside the graph!'
        )
    }

    @test()
    protected static async leavesTheSizeOfTheGraphToItsLayout() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isFalse(
            'viewPadding' in (lastFakeLateralFlowGraphProps ?? {}),
            'Did not leave the size of the graph to its layout!'
        )
    }

    @test()
    protected static async offersLeftAndRightInputsTurnedOn() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isEqualDeep(
            [this.inputToggle('Left'), this.inputToggle('Right')].map(
                (toggle) => toggle.checked
            ),
            [true, true],
            'Did not offer left and right inputs turned on!'
        )
    }

    @test()
    protected static async dimsNothingWhileBothInputsAreOn() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isEqualDeep(
            [this.drawnOpacities('nodes'), this.drawnOpacities('edges')],
            [
                [
                    ['receptor', undefined],
                    ['relay', undefined],
                    ['cortex', undefined],
                ],
                [
                    ['in', undefined],
                    ['up', undefined],
                    ['across', undefined],
                ],
            ],
            'Dimmed something while both inputs were on!'
        )
    }

    @test()
    protected static async hidesThePathOfATurnedOffInputOnBothSides() {
        render(<SignalFlowGraph flow={this.flow} />)

        fireEvent.click(this.inputToggle('Left'))

        assert.isEqualDeep(
            {
                nodes: this.drawnOpacities('nodes'),
                edges: this.drawnOpacities('edges'),
            },
            {
                nodes: [
                    ['receptor', { left: 0.25, right: 1 }],
                    ['relay', { left: 0.25, right: 1 }],
                    ['cortex', { left: 1, right: 1 }],
                ],
                edges: [
                    ['in', { left: 0, right: 1 }],
                    ['up', { left: 0, right: 1 }],
                    ['across', { left: 1, right: 1 }],
                ],
            },
            'Did not hide the path of a turned off input on both sides!'
        )
    }

    @test()
    protected static async removesEverythingWhenBothInputsAreOff() {
        render(<SignalFlowGraph flow={this.flow} />)

        fireEvent.click(this.inputToggle('Left'))
        fireEvent.click(this.inputToggle('Right'))

        assert.isEqualDeep(
            [this.drawnOpacities('nodes'), this.drawnOpacities('edges')],
            [[], []],
            'Did not remove everything when both inputs were off!'
        )
    }

    @test()
    protected static async offersEachStartingPointTurnedOn() {
        render(<SignalFlowGraph flow={this.twoStartFlow} />)
        this.openSettings()

        const group = screen.getByRole('group', {
            name: 'Show signals that start at',
        })

        assert.isEqualDeep(
            [...group.querySelectorAll('label')].map((label) => [
                label.textContent,
                label.querySelector('input')?.checked,
            ]),
            [
                ['Receptor', true],
                ['Other receptor', true],
            ],
            'Did not offer each starting point turned on!'
        )
    }

    @test()
    protected static async putsStartingPointsAtTheSameSiteOnOneLine() {
        render(<SignalFlowGraph flow={this.sitedStartFlow} />)
        this.openSettings()

        const group = screen.getByRole('group', {
            name: 'Show signals that start at',
        })

        assert.isEqualDeep(
            [...group.querySelectorAll('.signal-flow__start-line')].map(
                (line) => [
                    line.querySelector('.signal-flow__start-site')?.textContent,
                    ...[...line.querySelectorAll('label')].map((label) => [
                        label.textContent,
                        label
                            .querySelector('input')
                            ?.getAttribute('aria-label'),
                    ]),
                ]
            ),
            [
                ['Calf', ['CT', 'CT, Calf'], ['Aβ', 'Aβ, Calf']],
                ['Cheek', ['CT', 'CT, Cheek']],
                [undefined, ['Other receptor', null]],
            ],
            'Did not put starting points at the same site on one line!'
        )
    }

    @test()
    protected static async turnsOffOneStartingPointAtASite() {
        render(<SignalFlowGraph flow={this.sitedStartFlow} />)
        this.openSettings()

        fireEvent.click(screen.getByRole('checkbox', { name: 'Aβ, Calf' }))

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            ['CT[6]', 'Other receptor[3]'],
            'Did not turn off one starting point at a site!'
        )
    }

    private static get sitedStartFlow(): Flow {
        const flow = this.twoStartFlow
        const [inEdge] = flow.edges
        const sited = (
            id: string,
            label: string,
            site: string,
            siteLabel: string
        ) => ({
            id,
            label,
            abbreviation: label,
            site,
            siteLabel,
        })

        return {
            nodes: [
                sited('ctCalf', 'CT (calf)', 'Calf', 'CT'),
                sited('abCalf', 'Aβ (calf)', 'Calf', 'Aβ'),
                sited('ctCheek', 'CT (cheek)', 'Cheek', 'CT'),
                ...flow.nodes.filter(({ id }) => id !== 'receptor'),
            ],
            edges: [
                ...['ctCalf', 'abCalf', 'ctCheek'].map((source) => ({
                    ...inEdge,
                    id: `${source}-in`,
                    source,
                    lengthCm: undefined,
                })),
                flow.edges[1],
            ],
        }
    }

    @test()
    protected static async removesAStartingPointThatIsTurnedOff() {
        render(<SignalFlowGraph flow={this.twoStartFlow} />)

        fireEvent.click(this.startToggle('Other receptor'))

        const shown = { left: 1, right: 1 }

        assert.isEqualDeep(
            {
                nodes: this.drawnOpacities('nodes'),
                edges: this.drawnOpacities('edges'),
            },
            {
                nodes: [
                    ['receptor', shown],
                    ['relay', shown],
                ],
                edges: [['in', shown]],
            },
            'Did not remove a starting point that was turned off!'
        )
    }

    @test()
    protected static async removesStructuresOnlyATurnedOffStartingPointReached() {
        render(<SignalFlowGraph flow={this.separateRelaysFlow} />)

        fireEvent.click(this.startToggle('Other receptor'))

        assert.isEqualDeep(
            this.drawnIds,
            { nodes: ['receptor', 'relay'], edges: ['in'] },
            'Did not remove structures only a turned off starting point reached!'
        )
    }

    @test()
    protected static async shrinksToNothingAsStartingPointsAreTurnedOff() {
        render(<SignalFlowGraph flow={this.separateRelaysFlow} />)

        const counts = ['Other receptor', 'Receptor'].map((label) => {
            fireEvent.click(this.startToggle(label))
            return this.drawnIds.nodes?.length
        })

        assert.isEqualDeep(
            counts,
            [2, 0],
            'Did not shrink to nothing as starting points were turned off!'
        )
    }

    @test()
    protected static async bringsBackStructuresInOrderWhenTurnedOnAgain() {
        render(<SignalFlowGraph flow={this.separateRelaysFlow} />)

        fireEvent.click(this.startToggle('Receptor'))
        const whileOff = this.drawnIds.nodes
        fireEvent.click(this.startToggle('Receptor'))

        assert.isEqualDeep(
            [whileOff, this.drawnIds.nodes],
            [
                ['other', 'otherRelay'],
                ['receptor', 'other', 'relay', 'otherRelay'],
            ],
            'Did not bring back structures in order when turned on again!'
        )
    }

    @test()
    protected static async removesWhatOnlyATurnedOffStreamReached() {
        render(<SignalFlowGraph flow={this.sharedGanglionFlow} />)

        fireEvent.click(this.startToggle('C-tactile, Calf'))

        assert.isEqualDeep(
            this.drawnIds,
            {
                nodes: ['ab', 'drg', 'dcn', 'cortex'],
                edges: ['ab-drg', 'drg-dcn', 'dcn-cortex'],
            },
            'Did not remove what only a turned off stream reached!'
        )
    }

    @test()
    protected static async removesATurnedOffStreamBetweenKeptStructures() {
        const flow = this.sharedGanglionFlow
        flow.edges.push({
            id: 'ct-shortcut',
            source: 'drg',
            target: 'cortex',
            side: 'ipsilateral',
            stream: 'C-tactile',
        })
        render(<SignalFlowGraph flow={flow} />)

        fireEvent.click(this.startToggle('C-tactile, Calf'))

        assert.isEqualDeep(
            this.drawnIds.edges,
            ['ab-drg', 'drg-dcn', 'dcn-cortex'],
            'Did not remove a turned off stream between kept structures!'
        )
    }

    @test()
    protected static async keepsEveryStreamWhenOneSideIsTurnedOff() {
        const flow = this.sharedGanglionFlow
        render(<SignalFlowGraph flow={flow} />)

        fireEvent.click(this.inputToggle('Left'))

        assert.isEqualDeep(
            this.drawnIds,
            {
                nodes: flow.nodes.map(({ id }) => id),
                edges: flow.edges.map(({ id }) => id),
            },
            'Did not keep every stream when one side was turned off!'
        )
    }

    private static get sharedGanglionFlow(): Flow {
        const start = (id: string, siteLabel: string) => ({
            id,
            label: `${siteLabel} (calf)`,
            abbreviation: id,
            site: 'Calf',
            siteLabel,
        })
        const connection = (
            source: string,
            target: string,
            stream?: string
        ): Flow['edges'][number] => ({
            id: `${source}-${target}`,
            source,
            target,
            side: 'ipsilateral',
            ...(stream ? { stream } : {}),
        })

        return {
            nodes: [
                start('ct', 'C-tactile'),
                start('ab', 'Aβ'),
                ...['drg', 'lamina', 'dcn', 'cortex'].map((id) => ({
                    id,
                    label: id,
                    abbreviation: id,
                })),
            ],
            edges: [
                connection('ct', 'drg', 'C-tactile'),
                connection('ab', 'drg', 'Aβ'),
                connection('drg', 'lamina', 'C-tactile'),
                connection('drg', 'dcn', 'Aβ'),
                connection('dcn', 'cortex'),
            ],
        }
    }

    private static get drawnIds() {
        return {
            nodes: lastFakeLateralFlowGraphProps?.nodes.map(({ id }) => id),
            edges: lastFakeLateralFlowGraphProps?.edges.map(({ id }) => id),
        }
    }

    private static get separateRelaysFlow(): Flow {
        const { nodes, edges } = this.twoStartFlow
        const [inEdge, otherInEdge] = edges

        return {
            nodes: [
                ...nodes,
                {
                    id: 'otherRelay',
                    label: 'Other relay',
                    abbreviation: 'ORe',
                },
            ],
            edges: [inEdge, { ...otherInEdge, target: 'otherRelay' }],
        }
    }

    @test()
    protected static async combinesStartingPointsWithSides() {
        render(<SignalFlowGraph flow={this.twoStartFlow} />)

        fireEvent.click(this.startToggle('Other receptor'))
        fireEvent.click(this.inputToggle('Left'))

        assert.isEqualDeep(
            this.drawnOpacities('edges'),
            [['in', { left: 0, right: 1 }]],
            'Did not combine starting points with sides!'
        )
    }

    @test()
    protected static async leavesATurnedOffStartingPointOutOfTheEstimates() {
        render(<SignalFlowGraph flow={this.twoStartFlow} />)

        fireEvent.click(this.startToggle('Other receptor'))

        assert.isEqualDeep(
            this.estimateRows,
            [['Receptor[3]', '20 cm', '133 ms', '']],
            'Did not leave a turned off starting point out of the estimates!'
        )
    }

    private static startToggle(label: string) {
        this.openSettings()

        return within(
            screen.getByRole('group', { name: 'Show signals that start at' })
        ).getByRole('checkbox', { name: label }) as HTMLInputElement
    }

    private static get twoStartFlow(): Flow {
        const fiber = {
            name: 'Slow',
            isMyelinated: false,
            minMps: 1,
            maxMps: 2,
        }

        return {
            nodes: [
                { id: 'receptor', label: 'Receptor', abbreviation: 'R' },
                { id: 'other', label: 'Other receptor', abbreviation: 'O' },
                { id: 'relay', label: 'Relay', abbreviation: 'Re' },
            ],
            edges: [
                {
                    id: 'in',
                    source: 'receptor',
                    target: 'relay',
                    side: 'ipsilateral',
                    lengthCm: 20,
                    fibers: [fiber],
                },
                {
                    id: 'other-in',
                    source: 'other',
                    target: 'relay',
                    side: 'ipsilateral',
                    lengthCm: 20,
                    fibers: [fiber],
                },
            ],
        }
    }

    @test()
    protected static async offersNoGroupSettingWithoutGroups() {
        render(<SignalFlowGraph flow={this.flow} />)
        this.openSettings()

        assert.isTrue(
            screen.queryByRole('checkbox', { name: 'Show groups' }) === null,
            'Offered a group setting without groups!'
        )
    }

    @test()
    protected static async drawsStructureGroupsWithoutLabelsAtFirst() {
        render(<SignalFlowGraph flow={this.groupedFlow} />)

        assert.isEqualDeep(
            {
                groups: lastFakeLateralFlowGraphProps?.nodes.map(
                    ({ group }) => group
                ),
                showsGroups: lastFakeLateralFlowGraphProps?.showsGroups,
            },
            {
                groups: ['Receptors', 'Receptors', 'Cortex'],
                showsGroups: false,
            },
            'Did not draw structure groups without labels at first!'
        )
    }

    @test()
    protected static async showsGroupLabelsWhenTurnedOn() {
        render(<SignalFlowGraph flow={this.groupedFlow} />)
        this.openSettings()

        fireEvent.click(screen.getByRole('checkbox', { name: 'Show groups' }))

        assert.isTrue(
            lastFakeLateralFlowGraphProps?.showsGroups === true,
            'Did not show group labels when turned on!'
        )
    }

    private static get groupedFlow(): Flow {
        const flow = this.flow
        const groups = ['Receptors', 'Receptors', 'Cortex']

        return {
            ...flow,
            nodes: flow.nodes.map((node, index) => ({
                ...node,
                group: groups[index],
            })),
        }
    }

    @test()
    protected static async explainsTheTogglesAsWhereSignalsStart() {
        render(<SignalFlowGraph flow={this.flow} />)
        this.openSettings()

        assert.isTrue(
            screen.queryByRole('group', {
                name: 'Show signals that start on the',
            }) !== null,
            'Did not explain the toggles as where signals start!'
        )
    }

    @test()
    protected static async drawsConnectionsWithoutTheirDetails() {
        render(<SignalFlowGraph flow={this.detailedFlow} />)

        assert.isEqualDeep(
            lastFakeLateralFlowGraphProps?.edges,
            [
                {
                    id: 'up',
                    source: 'relay',
                    target: 'cortex',
                    side: 'contralateral',
                },
            ],
            'Did not draw connections without their details!'
        )
    }

    @test()
    protected static async drawsConnectionsWithTheirStreams() {
        render(<SignalFlowGraph flow={this.sharedGanglionFlow} />)

        assert.isEqualDeep(
            lastFakeLateralFlowGraphProps?.edges.map(({ stream }) => stream),
            ['C-tactile', 'Aβ', 'C-tactile', 'Aβ', undefined],
            'Did not draw connections with their streams!'
        )
    }

    @test()
    protected static async keepsTheDrawnGraphSteadyWhileHovering() {
        render(<SignalFlowGraph flow={this.detailedFlow} />)
        const drawnBefore = lastFakeLateralFlowGraphProps

        this.hoverConnection('up-left-right')

        assert.isTrue(
            lastFakeLateralFlowGraphProps?.nodes === drawnBefore?.nodes &&
                lastFakeLateralFlowGraphProps?.edges === drawnBefore?.edges,
            'Did not keep the drawn graph steady while hovering!'
        )
    }

    @test()
    protected static async showsTheDetailsOfAHoveredConnection() {
        render(<SignalFlowGraph flow={this.detailedFlow} heightCm={210} />)

        this.hoverConnection('up-left-right')

        assert.isEqualDeep(
            this.tooltipLines,
            [
                'Source: Relay',
                'Target: → Cortex',
                'Side: crosses midline',
                'Length: ≈ 60 cm, scaled to 210 cm tall',
                'Fiber: Fast fiber, myelinated',
                'Speed: 30 m/s (average of 10–50 m/s)',
                'Time: 20 ms',
                'Fiber: Slow fiber, unmyelinated',
                'Speed: 1 m/s',
                'Time: 600 ms',
            ],
            'Did not show the details of a hovered connection!'
        )
    }

    @test()
    protected static async keepsLengthsThatDoNotScaleWithHeight() {
        const flow = this.detailedFlow
        flow.edges[0] = { ...flow.edges[0], scalesWithHeight: false }
        render(<SignalFlowGraph flow={flow} heightCm={210} />)

        this.hoverConnection('up-left-right')

        assert.isEqual(
            this.tooltipLines[3],
            'Length: ≈ 50 cm, same at any height',
            'Did not keep a length that does not scale with height!'
        )
    }

    @test()
    protected static async namesAHoveredConnectionWithoutDetails() {
        render(<SignalFlowGraph flow={this.flow} />)

        this.hoverConnection('in-right-right')

        assert.isEqualDeep(
            this.tooltipLines,
            ['Source: Receptor', 'Target: → Relay', 'Side: same side'],
            'Did not name a hovered connection without details!'
        )
    }

    @test()
    protected static async hidesTheDetailsAfterLeavingTheConnection() {
        render(<SignalFlowGraph flow={this.detailedFlow} />)
        this.hoverConnection('up-left-right')

        act(() => {
            lastFakeLateralFlowGraphProps?.onEdgeMouseLeave?.(
                {} as React.MouseEvent,
                { id: 'up-left-right' } as Edge
            )
        })

        assert.isTrue(
            screen.queryByRole('tooltip') === null,
            'Did not hide the details after leaving the connection!'
        )
    }

    private static hoverConnection(drawnId: string, clientX = 0, clientY = 0) {
        act(() => {
            lastFakeLateralFlowGraphProps?.onEdgeMouseEnter?.(
                { clientX, clientY } as React.MouseEvent,
                { id: drawnId } as Edge
            )
        })
    }

    private static drawnOpacities(kind: 'nodes' | 'edges') {
        return (lastFakeLateralFlowGraphProps?.[kind] ?? []).map(
            ({ id, opacity }) => [id, opacity]
        )
    }

    @test()
    protected static async emphasizesOnlyTheNamesOfTheConnectedStructures() {
        render(<SignalFlowGraph flow={this.detailedFlow} />)

        this.hoverConnection('up-left-right')

        assert.isEqualDeep(
            [...screen.getByRole('tooltip').querySelectorAll('strong')].map(
                ({ textContent }) => textContent
            ),
            ['Relay', 'Cortex'],
            'Did not emphasize only the names of the connected structures!'
        )
    }

    @test()
    protected static async opensTheTooltipLeftwardOnTheRightHalf() {
        render(<SignalFlowGraph flow={this.detailedFlow} />)
        this.giveTheCardAWidthOf(1000)

        this.hoverConnection('up-left-right', 800)

        assert.isTrue(
            screen
                .getByRole('tooltip')
                .classList.contains('signal-flow__tooltip--leftward'),
            'Did not open the tooltip leftward on the right half!'
        )
    }

    @test()
    protected static async opensTheTooltipRightwardOnTheLeftHalf() {
        render(<SignalFlowGraph flow={this.detailedFlow} />)
        this.giveTheCardAWidthOf(1000)

        this.hoverConnection('up-left-right', 200)

        assert.isFalse(
            screen
                .getByRole('tooltip')
                .classList.contains('signal-flow__tooltip--leftward'),
            'Did not open the tooltip rightward on the left half!'
        )
    }

    @test()
    protected static async keepsARightwardTooltipInsideTheCard() {
        this.hoverOnANarrowCard({ clientX: 150, tooltipWidth: 300 })

        assert.isEqual(
            this.tooltipLeftEdge(300),
            380 - 300 - 8,
            'Did not keep a rightward tooltip inside the card!'
        )
    }

    @test()
    protected static async keepsALeftwardTooltipInsideTheCard() {
        this.hoverOnANarrowCard({ clientX: 230, tooltipWidth: 300 })

        assert.isEqual(
            this.tooltipLeftEdge(300),
            8,
            'Did not keep a leftward tooltip inside the card!'
        )
    }

    @test()
    protected static async keepsATooltipThatFitsNextToTheCursor() {
        this.hoverOnANarrowCard({ clientX: 50, tooltipWidth: 100 })

        assert.isEqual(
            this.tooltipLeftEdge(100),
            50 + 14,
            'Did not keep a tooltip that fits next to the cursor!'
        )
    }

    @test()
    protected static async opensTheTooltipBelowTheCursorWhereItFits() {
        this.hoverOnANarrowCard({ clientY: 100, tooltipHeight: 200 })

        assert.isEqual(
            this.tooltipTop,
            100 + 14,
            'Did not open the tooltip below the cursor where it fits!'
        )
    }

    @test()
    protected static async opensTheTooltipUpwardNearTheBottom() {
        this.hoverOnANarrowCard({ clientY: 500, tooltipHeight: 200 })

        assert.isEqual(
            this.tooltipTop,
            500 - 14 - 200,
            'Did not open the tooltip upward near the bottom!'
        )
    }

    @test()
    protected static async keepsATooltipTooTallForEitherSideBelowTheTop() {
        this.hoverOnANarrowCard({ clientY: 300, tooltipHeight: 400 })

        assert.isEqual(
            this.tooltipTop,
            8,
            'Did not keep a tall tooltip below the top of the card!'
        )
    }

    private static hoverOnANarrowCard(options: {
        clientX?: number
        clientY?: number
        tooltipWidth?: number
        tooltipHeight?: number
    }) {
        const { clientX = 0, clientY = 0 } = options
        const { tooltipWidth = 100, tooltipHeight = 100 } = options
        const cardWidth = 380
        const cardHeight = 600

        render(<SignalFlowGraph flow={this.detailedFlow} />)
        this.giveTheCardAWidthOf(cardWidth)

        const sizeOf = (property: string, px: number) =>
            Object.defineProperty(HTMLElement.prototype, property, {
                configurable: true,
                get: () => px,
            })
        sizeOf('offsetWidth', tooltipWidth)
        sizeOf('clientWidth', cardWidth)
        sizeOf('offsetHeight', tooltipHeight)
        sizeOf('clientHeight', cardHeight)

        try {
            this.hoverConnection('up-left-right', clientX, clientY)
        } finally {
            sizeOf('offsetWidth', 0)
            sizeOf('clientWidth', 0)
            sizeOf('offsetHeight', 0)
            sizeOf('clientHeight', 0)
        }
    }

    private static get tooltipTop() {
        const { style } = screen.getByRole('tooltip')

        return parseFloat(style.top) + parseFloat(style.marginTop)
    }

    private static tooltipLeftEdge(tooltipWidth: number) {
        const { style, classList } = screen.getByRole('tooltip')
        const anchor = parseFloat(style.left) + parseFloat(style.marginLeft)

        return classList.contains('signal-flow__tooltip--leftward')
            ? anchor - tooltipWidth
            : anchor
    }

    private static giveTheCardAWidthOf(width: number) {
        const card = document.querySelector('.signal-flow')!
        card.getBoundingClientRect = () =>
            ({ left: 0, top: 0, width, height: 600 }) as DOMRect
    }

    private static get tooltipLines() {
        const tooltip = screen.getByRole('tooltip')

        return [...tooltip.querySelectorAll('dl > div')].map(
            (row) =>
                `${row.querySelector('dt')?.textContent}: ${row.querySelector('dd')?.textContent}`
        )
    }

    private static get detailedFlow(): Flow {
        return {
            nodes: this.flow.nodes,
            edges: [
                {
                    id: 'up',
                    source: 'relay',
                    target: 'cortex',
                    side: 'contralateral',
                    lengthCm: 50,
                    scalesWithHeight: true,
                    fibers: [
                        {
                            name: 'Fast fiber',
                            isMyelinated: true,
                            minMps: 10,
                            maxMps: 50,
                        },
                        {
                            name: 'Slow fiber',
                            isMyelinated: false,
                            minMps: 1,
                            maxMps: 1,
                        },
                    ],
                },
            ],
        }
    }

    @test()
    protected static async keepsSettingsClosedUntilTheGearIsChosen() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isTrue(
            this.settingsButton.getAttribute('aria-expanded') === 'false' &&
                screen.queryByRole('checkbox', { name: 'Left' }) === null,
            'Did not keep settings closed until the gear was chosen!'
        )
    }

    @test()
    protected static async opensSettingsWithTheGear() {
        render(<SignalFlowGraph flow={this.flow} />)

        fireEvent.click(this.settingsButton)

        assert.isTrue(
            this.settingsButton.getAttribute('aria-expanded') === 'true' &&
                screen.queryByRole('checkbox', { name: 'Left' }) !== null,
            'Did not open settings with the gear!'
        )
    }

    @test()
    protected static async closesSettingsWithTheGear() {
        render(<SignalFlowGraph flow={this.flow} />)
        fireEvent.click(this.settingsButton)

        fireEvent.click(this.settingsButton)

        assert.isTrue(
            screen.queryByRole('checkbox', { name: 'Left' }) === null,
            'Did not close settings with the gear!'
        )
    }

    @test()
    protected static async offersMetricAndImperialUnitsForLengths() {
        render(<SignalFlowGraph flow={this.detailedFlow} />)
        this.openSettings()

        assert.isEqualDeep(
            [this.unitChoice('Metric'), this.unitChoice('Imperial')].map(
                (choice) => choice.checked
            ),
            [true, false],
            'Did not offer metric and imperial units for lengths!'
        )
    }

    @test()
    protected static async offersNoUnitsWithoutLengths() {
        render(<SignalFlowGraph flow={this.flow} />)
        this.openSettings()

        assert.isTrue(
            screen.queryByRole('radiogroup', { name: 'Units' }) === null,
            'Offered units without lengths!'
        )
    }

    @test()
    protected static async reportsTheChosenUnits() {
        let chosen: string | undefined
        render(
            <SignalFlowGraph
                flow={this.detailedFlow}
                onUnitsChange={(units) => (chosen = units)}
            />
        )
        this.openSettings()

        fireEvent.click(this.unitChoice('Imperial'))

        assert.isEqual(chosen, 'imperial', 'Did not report the chosen units!')
    }

    @test()
    protected static async showsTheDetailsOfAHoveredConnectionInImperial() {
        render(
            <SignalFlowGraph
                flow={this.detailedFlow}
                heightCm={210}
                units="imperial"
            />
        )

        this.hoverConnection('up-left-right')

        assert.isEqualDeep(
            this.tooltipLines,
            [
                'Source: Relay',
                'Target: → Cortex',
                'Side: crosses midline',
                'Length: ≈ 24 in, scaled to 6\'11" tall',
                'Fiber: Fast fiber, myelinated',
                'Speed: 98 ft/s (average of 33–164 ft/s)',
                'Time: 20 ms',
                'Fiber: Slow fiber, unmyelinated',
                'Speed: 3.3 ft/s',
                'Time: 600 ms',
            ],
            'Did not show the details of a hovered connection in imperial!'
        )
    }

    @test()
    protected static async keepsUnscaledLengthsInImperial() {
        const flow = this.detailedFlow
        flow.edges[0] = { ...flow.edges[0], scalesWithHeight: false }
        render(<SignalFlowGraph flow={flow} units="imperial" />)

        this.hoverConnection('up-left-right')

        assert.isEqual(
            this.tooltipLines[3],
            'Length: ≈ 20 in, same at any height',
            'Did not keep an unscaled length in imperial!'
        )
    }

    @test()
    protected static async showsNoEstimatesTableWithoutLengths() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isTrue(
            screen.queryByRole('table', { name: /Conduction estimates/ }) ===
                null,
            'Showed an estimates table without lengths!'
        )
    }

    @test()
    protected static async showsSingleLengthAndTimeColumns() {
        render(<SignalFlowGraph flow={this.chainFlow} />)

        const table = screen.getByRole('table', {
            name: /Conduction estimates/,
        })

        assert.isEqualDeep(
            [...table.querySelectorAll('thead th')].map(
                (header) => header.textContent
            ),
            ['Connection', 'Fiber', 'Speed', 'Length', 'Time', 'Arrival'],
            'Did not show single length and time columns!'
        )
    }

    @test()
    protected static async tabulatesEachStartingPointWithAverageSpeedsAndTotal() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [
                ['Receptor[6]'],
                [
                    'R → Re',
                    'Slow unmyelinated',
                    '1.5 m/s',
                    '20 cm',
                    '133 ms',
                    '133 ms',
                ],
                [
                    'Re → Cx crosses midline',
                    'Fast myelinated',
                    '30 m/s',
                    '50 cm',
                    '17 ms',
                    '150 ms',
                ],
                ['Total[3]', '70 cm', '150 ms', ''],
            ],
            'Did not tabulate each starting point with average speeds and a total!'
        )
    }

    @test()
    protected static async listsEachFiberOfAConnectionWithoutATotal() {
        this.renderExpanded(<SignalFlowGraph flow={this.detailedFlow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [
                ['Relay[6]'],
                [
                    'Re → Cx crosses midline',
                    'Fast fiber myelinated',
                    '30 m/s',
                    '50 cm',
                    '17 ms',
                    '17 ms',
                ],
                ['Slow fiber unmyelinated', '1 m/s', '500 ms', '500 ms'],
            ],
            'Did not list each fiber of a connection without a total!'
        )
    }

    @test()
    protected static async tabulatesInImperialUnits() {
        this.renderExpanded(
            <SignalFlowGraph flow={this.chainFlow} units="imperial" />
        )

        assert.isEqualDeep(
            this.estimateRows[1],
            [
                'R → Re',
                'Slow unmyelinated',
                '4.9 ft/s',
                '8 in',
                '133 ms',
                '133 ms',
            ],
            'Did not tabulate in imperial units!'
        )
    }

    @test()
    protected static async listsALoopingChainWithoutATotal() {
        const flow = this.chainFlow
        flow.edges.push({
            id: 'back',
            source: 'cortex',
            target: 'relay',
            side: 'contralateral',
            lengthCm: 50,
            scalesWithHeight: false,
            fibers: [
                { name: 'Fast', isMyelinated: true, minMps: 10, maxMps: 50 },
            ],
        })
        this.renderExpanded(<SignalFlowGraph flow={flow} />)

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            [
                'Receptor[6]',
                'R → Re',
                'Re → Cx crosses midline',
                'Cx → Re crosses midline',
            ],
            'Did not list a looping chain without a total!'
        )
    }

    @test()
    protected static async tabulatesEachRouteOfABranchingStartWithItsOwnTotal() {
        this.renderExpanded(<SignalFlowGraph flow={this.branchingFlow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [
                ['Receptor[6]'],
                ['to Relay[6]'],
                [
                    'R → Re',
                    'Slow unmyelinated',
                    '1.5 m/s',
                    '20 cm',
                    '133 ms',
                    '133 ms',
                ],
                ['Total[3]', '20 cm', '133 ms', ''],
                ['to Cortex[6]'],
                [
                    'R → Cx crosses midline',
                    'Fast myelinated',
                    '30 m/s',
                    '50 cm',
                    '17 ms',
                    '17 ms',
                ],
                ['Total[3]', '50 cm', '17 ms', ''],
            ],
            'Did not tabulate each route of a branching start with its own total!'
        )
    }

    @test()
    protected static async namesTheStructuresARoutePassesThrough() {
        const flow = this.chainFlow
        flow.edges.push({ ...flow.edges[1], id: 'skip', source: 'receptor' })
        this.renderExpanded(<SignalFlowGraph flow={flow} />)

        assert.isEqualDeep(
            this.estimateRows
                .map(([first]) => first)
                .filter((first) => first?.startsWith('to ')),
            ['to Cortex via Re[6]', 'to Cortex[6]'],
            'Did not name the structures a route passes through!'
        )
    }

    @test()
    protected static async showsHowALengthWasEstimatedAndItsSource() {
        this.renderExpanded(
            <SignalFlowGraph flow={this.chainFlow} heightCm={210} />
        )

        this.openInfo('About the R → Re length')

        assert.isEqualDeep(
            this.infoLines,
            [
                'Length of R → Re',
                'Estimate: ≈ 24 cm, scaled to 210 cm tall from 20 cm at 175 cm',
                'Evidence: Human · measured · cadaver dissection',
                'Source: Gray’s Anatomy, 42nd ed.',
                'Note: Typical adult value.',
            ],
            'Did not show how a length was estimated and its source!'
        )
    }

    @test()
    protected static async saysWhenALengthHasNoSource() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)

        this.openInfo('About the Re → Cx length')

        assert.isEqualDeep(
            this.infoLines,
            [
                'Length of Re → Cx',
                'Estimate: ≈ 50 cm, same at any height',
                'Source: none recorded in the model',
            ],
            'Did not say when a length has no source!'
        )
    }

    @test()
    protected static async showsHowASpeedWasEstimatedAndItsSource() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)

        this.openInfo('About the R → Re Slow speed')

        assert.isEqualDeep(
            this.infoLines,
            [
                'Speed of Slow',
                'Estimate: 1.5 m/s (average of 1–2 m/s)',
                'Evidence: Human · measured · microneurography',
                'Source: Vallbo et al. 1999 · doi:10.1152/jn.1999.81.6.2753',
                'Checked: abstract only',
            ],
            'Did not show how a speed was estimated and its source!'
        )
    }

    @test()
    protected static async showsHowATimeWasWorkedOutAndItsSources() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)

        this.openInfo('About the R → Re Slow time')

        assert.isEqualDeep(
            this.infoLines,
            [
                'Time along R → Re',
                'Worked out: 20 cm ÷ 1.5 m/s = 133 ms',
                'Length basis: Human · measured',
                'Speed basis: Human · measured',
            ],
            'Did not show how a time was worked out and its sources!'
        )
    }

    @test()
    protected static async saysWhenATimeHasNoEvidence() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)

        this.openInfo('About the Re → Cx Fast time')

        assert.isEqualDeep(
            this.infoLines.slice(2),
            ['Length basis: none recorded', 'Speed basis: none recorded'],
            'Did not say when a time has no evidence!'
        )
    }

    @test()
    protected static async linksASourceToItsPage() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)

        this.openInfo('About the R → Re Slow speed')

        const link = screen.getByRole('link', { name: /Vallbo et al. 1999/ })

        assert.isEqualDeep(
            {
                href: link.getAttribute('href'),
                target: link.getAttribute('target'),
            },
            { href: 'https://example.org/vallbo', target: '_blank' },
            'Did not link a source to its page!'
        )
    }

    @test()
    protected static async keepsClickedInfoOpenWhileFocusMovesIntoIt() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)
        const button = this.infoButton('About the R → Re Slow speed')

        fireEvent.click(button)
        fireEvent.blur(button, {
            relatedTarget: screen.getByRole('link', { name: /Vallbo/ }),
        })

        assert.isTrue(
            screen.queryByRole('tooltip') !== null,
            'Did not keep clicked info open while focus moved into it!'
        )
    }

    @test()
    protected static async closesClickedInfoWhenFocusLeavesIt() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)
        const button = this.infoButton('About the R → Re Slow speed')

        fireEvent.click(button)
        fireEvent.blur(button, { relatedTarget: document.body })

        assert.isTrue(
            screen.queryByRole('tooltip') === null,
            'Did not close clicked info when focus left it!'
        )
    }

    @test()
    protected static async closesClickedInfoWhenFocusLeavesItsLink() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)
        const button = this.infoButton('About the R → Re Slow speed')
        fireEvent.click(button)
        const link = screen.getByRole('link', { name: /Vallbo/ })
        fireEvent.blur(button, { relatedTarget: link })

        fireEvent.blur(link, { relatedTarget: document.body })

        assert.isTrue(
            screen.queryByRole('tooltip') === null,
            'Did not close clicked info when focus left its link!'
        )
    }

    @test()
    protected static async showsInfoInImperialUnits() {
        this.renderExpanded(
            <SignalFlowGraph flow={this.chainFlow} units="imperial" />
        )

        this.openInfo('About the R → Re Slow time')

        assert.isEqualDeep(
            this.infoLines[1],
            'Worked out: 8 in ÷ 4.9 ft/s = 133 ms',
            'Did not show info in imperial units!'
        )
    }

    @test()
    protected static async hidesInfoUntilAsked() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)

        assert.isTrue(
            screen.queryByRole('tooltip') === null,
            'Showed info before it was asked for!'
        )
    }

    @test()
    protected static async hidesInfoAfterLeavingTheButton() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)
        const button = this.infoButton('About the R → Re length')

        fireEvent.mouseEnter(button)
        fireEvent.mouseLeave(button)

        assert.isTrue(
            screen.queryByRole('tooltip') === null,
            'Did not hide info after leaving the button!'
        )
    }

    @test()
    protected static async keepsClickedInfoOpenAfterLeavingTheButton() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)
        const button = this.infoButton('About the R → Re length')

        fireEvent.click(button)
        fireEvent.mouseLeave(button)

        assert.isTrue(
            screen.queryByRole('tooltip') !== null,
            'Did not keep clicked info open after leaving the button!'
        )
    }

    private static infoButton(name: string) {
        return screen.getByRole('button', { name })
    }

    private static openInfo(name: string) {
        fireEvent.mouseEnter(this.infoButton(name))
    }

    private static get infoLines() {
        const bubble = screen.getByRole('tooltip')

        return [
            bubble.querySelector('.signal-flow__tooltip-title')?.textContent,
            ...[...bubble.querySelectorAll('dl > div')].map(
                (row) =>
                    `${row.querySelector('dt')?.textContent}: ${row.querySelector('dd')?.textContent}`
            ),
        ]
    }

    @test()
    protected static async collapsesEstimatesToStartingPointsAtFirst() {
        render(<SignalFlowGraph flow={this.branchingFlow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [['Receptor[6]']],
            'Did not collapse estimates to starting points at first!'
        )
    }

    @test()
    protected static async totalsACollapsedStartingPointWithOneRoute() {
        render(<SignalFlowGraph flow={this.chainFlow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [['Receptor[3]', '70 cm', '150 ms', '']],
            'Did not total a collapsed starting point with one route!'
        )
    }

    @test()
    protected static async totalsEachSideOfACollapsedBranchingRoute() {
        render(<SignalFlowGraph flow={this.sidedFlow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [
                [
                    'Receptor[3]',
                    'Left 80 cmRight 50 cm',
                    'Left 153 msRight 143 ms',
                    '',
                ],
            ],
            'Did not total each side of a collapsed branching route!'
        )
    }

    @test()
    protected static async leavesACollapsedLoopingChainUntotalled() {
        const flow = this.chainFlow
        flow.edges.push({
            ...flow.edges[1],
            id: 'back',
            source: 'cortex',
            target: 'relay',
        })
        render(<SignalFlowGraph flow={flow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [['Receptor[6]']],
            'Did not leave a collapsed looping chain untotalled!'
        )
    }

    @test()
    protected static async expandsAStartingPointWithOneRouteToItsConnections() {
        render(<SignalFlowGraph flow={this.chainFlow} />)

        fireEvent.click(this.estimateToggle('Receptor'))

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            ['Receptor[6]', 'R → Re', 'Re → Cx crosses midline', 'Total[3]'],
            'Did not expand a starting point with one route to its connections!'
        )
    }

    @test()
    protected static async expandsAStartingPointWithRoutesToTheRoutes() {
        render(<SignalFlowGraph flow={this.branchingFlow} />)

        fireEvent.click(this.estimateToggle('Receptor'))

        assert.isEqualDeep(
            this.estimateRows,
            [
                ['Receptor[6]'],
                ['to Relay[3]', '20 cm', '133 ms', ''],
                ['to Cortex[3]', '50 cm', '17 ms', ''],
            ],
            'Did not expand a starting point with routes to the routes!'
        )
    }

    @test()
    protected static async expandsARouteToItsConnections() {
        render(<SignalFlowGraph flow={this.branchingFlow} />)
        fireEvent.click(this.estimateToggle('Receptor'))

        fireEvent.click(this.estimateToggle('to Cortex'))

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            [
                'Receptor[6]',
                'to Relay[3]',
                'to Cortex[6]',
                'R → Cx crosses midline',
                'Total[3]',
            ],
            'Did not expand a route to its connections!'
        )
    }

    @test()
    protected static async marksWhetherEachEstimateGroupIsOpen() {
        render(<SignalFlowGraph flow={this.branchingFlow} />)
        const start = this.estimateToggle('Receptor')
        const before = start.getAttribute('aria-expanded')

        fireEvent.click(start)

        assert.isEqualDeep(
            [before, start.getAttribute('aria-expanded')],
            ['false', 'true'],
            'Did not mark whether each estimate group is open!'
        )
    }

    @test()
    protected static async expandsAllEstimatesThenCollapsesAll() {
        render(<SignalFlowGraph flow={this.branchingFlow} />)
        const toggleAll = () =>
            screen.getByRole('button', { name: /^(Expand|Collapse) all$/ })
        const labelBefore = toggleAll().textContent

        fireEvent.click(toggleAll())
        const rowsExpanded = this.estimateRows.length
        const labelExpanded = toggleAll().textContent
        fireEvent.click(toggleAll())

        assert.isEqualDeep(
            {
                labelBefore,
                rowsExpanded,
                labelExpanded,
                rowsCollapsed: this.estimateRows.length,
            },
            {
                labelBefore: 'Expand all',
                rowsExpanded: 7,
                labelExpanded: 'Collapse all',
                rowsCollapsed: 1,
            },
            'Did not expand all estimates then collapse all!'
        )
    }

    @test()
    protected static async expandsAndCollapsesEstimatesOneLevelAtATime() {
        render(<SignalFlowGraph flow={this.branchingFlow} />)
        const expandLevel = screen.getByRole('button', {
            name: 'Expand one level',
        })
        const collapseLevel = screen.getByRole('button', {
            name: 'Collapse one level',
        })
        const counts = [this.estimateRows.length]

        fireEvent.click(expandLevel)
        counts.push(this.estimateRows.length)
        fireEvent.click(expandLevel)
        counts.push(this.estimateRows.length)
        fireEvent.click(collapseLevel)
        counts.push(this.estimateRows.length)

        assert.isEqualDeep(
            counts,
            [1, 3, 7, 3],
            'Did not expand and collapse estimates one level at a time!'
        )
    }

    private static estimateToggle(name: string) {
        return screen.getByRole('button', { name })
    }

    private static renderExpanded(element: React.ReactElement) {
        render(element)
        fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    }

    @test()
    protected static async branchesARouteIntoSidesOnceItsLengthsDiffer() {
        this.renderExpanded(<SignalFlowGraph flow={this.sidedFlow} />)

        assert.isEqualDeep(
            this.estimateRows.map((row) =>
                row.length > 4 ? [row[0], ...row.slice(3)] : row
            ),
            [
                ['Receptor[6]'],
                ['R → Re', '20 cm', '133 ms', '133 ms'],
                ['Left side[6]'],
                ['Re → Cx crosses midline', '60 cm', '20 ms', '153 ms'],
                ['Total[3]', '80 cm', '153 ms', ''],
                ['Right side[6]'],
                ['Re → Cx crosses midline', '30 cm', '10 ms', '143 ms'],
                ['Total[3]', '50 cm', '143 ms', ''],
            ],
            'Did not branch a route into sides once its lengths differ!'
        )
    }

    @test()
    protected static async keepsOneHeadingForARouteThatBranchesIntoSides() {
        const flow = this.sidedFlow
        flow.edges.push({ ...flow.edges[0], id: 'other', target: 'cortex' })
        this.renderExpanded(<SignalFlowGraph flow={flow} />)

        assert.isEqualDeep(
            this.estimateRows
                .map(([first]) => first)
                .filter((first) => first?.startsWith('to ')),
            ['to Cortex via Re[6]', 'to Cortex[6]'],
            'Did not keep one heading for a route that branches into sides!'
        )
    }

    @test()
    protected static async showsTheLengthForTheSideOfASplitRoute() {
        this.renderExpanded(<SignalFlowGraph flow={this.sidedFlow} />)

        this.openInfo('About the Re → Cx length, right side')

        assert.isEqualDeep(
            this.infoLines,
            [
                'Length of Re → Cx, right side',
                'Estimate: ≈ 30 cm, same at any height',
                'Source: none recorded in the model',
            ],
            'Did not show the length for the side of a split route!'
        )
    }

    @test()
    protected static async showsTheLengthForTheHoveredSide() {
        render(<SignalFlowGraph flow={this.sidedFlow} />)

        this.hoverConnection('up-right-left')

        assert.isEqualDeep(
            this.tooltipLines.slice(3),
            [
                'Length: ≈ 60 cm on the left side, same at any height',
                'Fiber: Fast, myelinated',
                'Speed: 30 m/s (average of 10–50 m/s)',
                'Time: 20 ms',
            ],
            'Did not show the length for the hovered side!'
        )
    }

    private static get sidedFlow(): Flow {
        const flow = this.chainFlow
        flow.edges[1] = { ...flow.edges[1], lengthCm: { left: 60, right: 30 } }
        return flow
    }

    @test()
    protected static async groupsSitedStartingPointsByStream() {
        render(<SignalFlowGraph flow={this.streamFlow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [['C-tactile[6]'], ['Aβ[6]']],
            'Did not group sited starting points by stream!'
        )
    }

    @test()
    protected static async totalsEachSiteOfAStream() {
        render(<SignalFlowGraph flow={this.streamFlow} />)

        fireEvent.click(this.estimateToggle('C-tactile'))

        assert.isEqualDeep(
            this.estimateRows,
            [
                ['C-tactile[6]'],
                ['CL → Re[3]', '20 cm', '133 ms', ''],
                ['CC → Re[3]', '20 cm', '133 ms', ''],
                ['Aβ[6]'],
            ],
            'Did not total each site of a stream!'
        )
    }

    @test()
    protected static async expandsASiteToItsConnections() {
        render(<SignalFlowGraph flow={this.streamFlow} />)
        fireEvent.click(this.estimateToggle('C-tactile'))

        fireEvent.click(this.estimateToggle('CC → Re'))

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            [
                'C-tactile[6]',
                'CL → Re[3]',
                'CC → Re[6]',
                'CC → Re',
                'Total[3]',
                'Aβ[6]',
            ],
            'Did not expand a site to its connections!'
        )
    }

    @test()
    protected static async indentsConnectionsToTheirHeading() {
        render(<SignalFlowGraph flow={this.streamFlow} />)
        fireEvent.click(this.estimateToggle('C-tactile'))
        fireEvent.click(this.estimateToggle('CC → Re'))

        assert.isEqualDeep(
            ['CC → Re', 'Total'].map(
                (text) =>
                    screen.getByText(text, { selector: 'td, th' }).style
                        .paddingLeft
            ),
            ['52px', '52px'],
            'Did not indent connections to their heading!'
        )
    }

    @test()
    protected static async dropsALineFromEachOpenToggleThroughItsRows() {
        render(<SignalFlowGraph flow={this.streamFlow} />)
        fireEvent.click(this.estimateToggle('C-tactile'))
        fireEvent.click(this.estimateToggle('CC → Re'))

        const positionsOf = (text: string, selector: string) =>
            screen
                .getByText(text, { selector })
                .closest('td, th') as HTMLElement

        assert.isEqualDeep(
            {
                stream: this.guidePositions(
                    this.estimateToggle('C-tactile').closest('th')!
                ),
                site: this.guidePositions(
                    this.estimateToggle('CC → Re').closest('th')!
                ),
                connection: this.guidePositions(positionsOf('CC → Re', 'td')),
                total: this.guidePositions(positionsOf('Total', 'th')),
            },
            {
                stream: ['23px 100%'],
                site: ['23px 0px', '39px 100%'],
                connection: ['23px 0px', '39px 0px'],
                total: [
                    '23px 0px',
                    '23px 12px',
                    '23px 15px',
                    '39px 0px',
                    '39px 12px',
                    '39px 15px',
                ],
            },
            'Did not drop a line from each open toggle through its rows!'
        )
    }

    @test()
    protected static async startsEachLineAtTheTipOfItsOpenToggle() {
        render(<SignalFlowGraph flow={this.streamFlow} />)
        fireEvent.click(this.estimateToggle('C-tactile'))
        fireEvent.click(this.estimateToggle('CC → Re'))

        assert.isEqualDeep(
            ['C-tactile', 'CC → Re'].map((name) =>
                this.estimateToggle(name)
                    .closest('th')!
                    .style.getPropertyValue('--guide-sizes')
            ),
            ['1px 10px', '1px 100%, 1px 8px'],
            'Did not start each line at the tip of its open toggle!'
        )
    }

    @test()
    protected static async roundsTimesOnlyWhenShowingThem() {
        render(<SignalFlowGraph flow={this.fractionalFlow} />)
        const collapsed = this.estimateRows

        fireEvent.click(this.estimateToggle('Receptor'))

        assert.isEqualDeep(
            [collapsed, this.estimateRows.slice(1).map((row) => row.slice(-2))],
            [
                [['Receptor[3]', '3 cm', '3 ms', '']],
                [
                    ['1 ms', '1 ms'],
                    ['1 ms', '3 ms'],
                    ['3 ms', ''],
                ],
            ],
            'Did not round times only when showing them!'
        )
    }

    @test()
    protected static async roundsTheTimeInAnInfoBubble() {
        render(<SignalFlowGraph flow={this.fractionalFlow} />)
        fireEvent.click(this.estimateToggle('Receptor'))

        this.openInfo('About the R → Re Fiber time')

        assert.isEqual(
            this.infoLines[1],
            'Worked out: 1 cm ÷ 10 m/s = 1 ms',
            'Did not round the time in an info bubble!'
        )
    }

    @test()
    protected static async roundsTheTimeOfAHoveredConnection() {
        render(<SignalFlowGraph flow={this.fractionalFlow} />)

        this.hoverConnection('in-left-left')

        assert.isEqual(
            this.tooltipLines.at(-1),
            'Time: 1 ms',
            'Did not round the time of a hovered connection!'
        )
    }

    @test()
    protected static async marksHeadingRowsSoTheirTotalsAlign() {
        render(<SignalFlowGraph flow={this.chainFlow} />)

        assert.isTrue(
            this.estimateTableRows[0].classList.contains('conduction__heading'),
            'Did not mark heading rows so their totals align!'
        )
    }

    private static get fractionalFlow(): Flow {
        const flow = this.chainFlow

        return {
            ...flow,
            edges: flow.edges.map((edge) => ({
                ...edge,
                lengthCm: 1.3,
                fibers: [
                    {
                        name: 'Fiber',
                        isMyelinated: true,
                        minMps: 10,
                        maxMps: 10,
                    },
                ],
            })),
        }
    }

    @test()
    protected static async endsEachLineWithAFootAtItsLastRow() {
        this.renderExpanded(<SignalFlowGraph flow={this.streamFlow} />)

        assert.isEqualDeep(
            this.rowFeet,
            [
                ['C-tactile', []],
                ['CL → Re', []],
                ['CL → Re', []],
                ['Total', ['39px']],
                ['CC → Re', []],
                ['CC → Re', []],
                ['Total', ['23px', '39px']],
                ['Aβ', []],
                ['AL → Re', []],
                ['AL → Re', []],
                ['Total', ['23px', '39px']],
            ],
            'Did not end each line with a foot at its last row!'
        )
    }

    @test()
    protected static async keepsThePiecesOfAFootFromOverlapping() {
        this.renderExpanded(<SignalFlowGraph flow={this.chainFlow} />)

        const { style } = this.estimateTableRows.at(-1)!.cells[0]

        assert.isEqualDeep(
            [
                style.getPropertyValue('--guide-sizes'),
                style.getPropertyValue('--guide-positions'),
            ],
            ['1px 12px, 1px 3px, 7px 1px', '23px 0px, 23px 12px, 23px 15px'],
            'Did not keep the pieces of a foot from overlapping!'
        )
    }

    @test()
    protected static async levelsAFootWithTheToggleOfAClosedSite() {
        render(<SignalFlowGraph flow={this.streamFlow} />)

        fireEvent.click(this.estimateToggle('C-tactile'))
        const compact = this.footHeightOf('CC → Re')
        fireEvent.click(this.estimateToggle('CL → Re'))

        assert.isEqualDeep(
            [compact, this.footHeightOf('CC → Re')],
            ['17px', '29px'],
            'Did not level a foot with the toggle of a closed site!'
        )
    }

    @test()
    protected static async levelsAFootWithTheToggleOfAClosedRoute() {
        render(<SignalFlowGraph flow={this.branchingFlow} />)

        fireEvent.click(this.estimateToggle('Receptor'))
        const compact = this.footHeightOf('to Cortex')
        fireEvent.click(this.estimateToggle('to Relay'))

        assert.isEqualDeep(
            [compact, this.footHeightOf('to Cortex')],
            ['16px', '28px'],
            'Did not level a foot with the toggle of a closed route!'
        )
    }

    @test()
    protected static async centersAFootOnTheLastConnectionWithoutATotal() {
        this.renderExpanded(<SignalFlowGraph flow={this.detailedFlow} />)

        const { style } = this.estimateTableRows[1].cells[0]

        assert.isEqualDeep(
            [
                style.getPropertyValue('--guide-sizes'),
                style.getPropertyValue('--guide-positions'),
            ],
            [
                '1px calc(50% - 3.5px), 1px 3px, 7px 1px',
                '23px 0px, 23px calc(50% - 2px), 23px 50%',
            ],
            'Did not center a foot on the last connection without a total!'
        )
    }

    private static footHeightOf(name: string) {
        const cell = this.estimateToggle(name).closest('th')!
        return this.guidePositions(cell).at(-1)?.split(' ')[1]
    }

    @test()
    protected static async endsALineAtItsLastEntryWhenThatIsClosed() {
        render(<SignalFlowGraph flow={this.streamFlow} />)

        fireEvent.click(this.estimateToggle('C-tactile'))

        assert.isEqualDeep(
            this.rowFeet,
            [
                ['C-tactile', []],
                ['CL → Re', []],
                ['CC → Re', ['23px']],
                ['Aβ', []],
            ],
            'Did not end a line at its last entry when that is closed!'
        )
    }

    @test()
    protected static async endsALineAfterTheLastOfSeveralRoutes() {
        this.renderExpanded(<SignalFlowGraph flow={this.branchingFlow} />)

        assert.isEqualDeep(
            this.rowFeet.map(([, feet]) => feet),
            [[], [], [], ['39px'], [], [], ['23px', '39px']],
            'Did not end a line after the last of several routes!'
        )
    }

    @test()
    protected static async endsALineAfterTheLastSideOfARoute() {
        this.renderExpanded(<SignalFlowGraph flow={this.sidedFlow} />)

        assert.isEqualDeep(
            this.rowFeet.map(([, feet]) => feet),
            [[], [], [], [], [], [], [], ['23px']],
            'Did not end a line after the last side of a route!'
        )
    }

    @test()
    protected static async endsALineAtTheLastConnectionWithoutATotal() {
        this.renderExpanded(<SignalFlowGraph flow={this.detailedFlow} />)

        assert.isEqualDeep(
            this.rowFeet.slice(0, 2).map(([, feet]) => feet),
            [[], ['23px']],
            'Did not end a line at the last connection without a total!'
        )
    }

    @test()
    protected static async spacesEntriesThatFollowAnOpenEntry() {
        this.renderExpanded(<SignalFlowGraph flow={this.streamFlow} />)

        assert.isEqualDeep(
            this.spacedRows,
            ['CC → Re', 'Aβ'],
            'Did not space entries that follow an open entry!'
        )
    }

    @test()
    protected static async spacesRoutesThatFollowAnOpenRoute() {
        this.renderExpanded(<SignalFlowGraph flow={this.branchingFlow} />)

        assert.isEqualDeep(
            this.spacedRows,
            ['to Cortex'],
            'Did not space routes that follow an open route!'
        )
    }

    @test()
    protected static async keepsEntriesCompactAfterAClosedEntry() {
        render(<SignalFlowGraph flow={this.streamFlow} />)

        fireEvent.click(this.estimateToggle('C-tactile'))

        assert.isEqualDeep(
            this.spacedRows,
            ['Aβ'],
            'Did not keep entries compact after a closed entry!'
        )
    }

    private static get rowFeet() {
        return this.estimateTableRows.map((row) => {
            const cell = row.cells[0]
            const positions = this.guidePositions(cell)
            const feet = cell.style
                .getPropertyValue('--guide-sizes')
                .split(/,\s*/)
                .flatMap((size, index) =>
                    size === '7px 1px' ? [positions[index].split(' ')[0]] : []
                )

            return [cell.textContent, feet]
        })
    }

    private static get spacedRows() {
        return this.estimateTableRows
            .filter((row) => row.classList.contains('conduction__spaced'))
            .map((row) => row.cells[0].textContent)
    }

    private static get estimateTableRows() {
        const table = screen.getByRole('table', {
            name: /Conduction estimates/,
        })

        return [...table.querySelectorAll<HTMLTableRowElement>('tbody tr')]
    }

    @test()
    protected static async drawsNoLineFromAClosedToggle() {
        render(<SignalFlowGraph flow={this.streamFlow} />)

        assert.isEqualDeep(
            this.guidePositions(
                this.estimateToggle('C-tactile').closest('th')!
            ),
            [],
            'Drew a line from a closed toggle!'
        )
    }

    private static guidePositions(cell: HTMLElement) {
        const positions = cell.style.getPropertyValue('--guide-positions')
        return positions ? positions.split(/,\s*/) : []
    }

    @test()
    protected static async indentsConnectionsUnderAStartingPoint() {
        render(<SignalFlowGraph flow={this.chainFlow} />)

        fireEvent.click(this.estimateToggle('Receptor'))

        assert.isEqualDeep(
            screen.getByText('R → Re', { selector: 'td' }).style.paddingLeft,
            '36px',
            'Did not indent connections under a starting point!'
        )
    }

    @test()
    protected static async namesASiteWithSeveralRoutesByItsStart() {
        const flow = this.streamFlow
        flow.nodes.push({ id: 'cortex', label: 'Cortex', abbreviation: 'Cx' })
        flow.edges.push({
            ...flow.edges[0],
            id: 'ctCalf-cortex',
            target: 'cortex',
        })
        render(<SignalFlowGraph flow={flow} />)

        fireEvent.click(this.estimateToggle('C-tactile'))

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            ['C-tactile[6]', 'CL[6]', 'CC → Re[3]', 'Aβ[6]'],
            'Did not name a site with several routes by its start!'
        )
    }

    @test()
    protected static async expandsStreamsSitesAndConnectionsOneLevelAtATime() {
        render(<SignalFlowGraph flow={this.streamFlow} />)
        const expandLevel = screen.getByRole('button', {
            name: 'Expand one level',
        })
        const counts = [this.estimateRows.length]

        fireEvent.click(expandLevel)
        counts.push(this.estimateRows.length)
        fireEvent.click(expandLevel)
        counts.push(this.estimateRows.length)

        assert.isEqualDeep(
            counts,
            [2, 5, 11],
            'Did not expand streams, sites and connections one level at a time!'
        )
    }

    @test()
    protected static async followsOnlyItsOwnStreamThroughASharedStructure() {
        const fiber = {
            name: 'Fiber',
            isMyelinated: true,
            minMps: 1,
            maxMps: 1,
        }
        const connection = (
            source: string,
            target: string,
            stream?: string
        ): Flow['edges'][number] => ({
            id: `${source}-${target}`,
            source,
            target,
            side: 'ipsilateral',
            lengthCm: 10,
            fibers: [fiber],
            ...(stream ? { stream } : {}),
        })
        const node = (id: string, abbreviation: string) => ({
            id,
            label: abbreviation,
            abbreviation,
        })
        render(
            <SignalFlowGraph
                flow={{
                    nodes: [
                        {
                            ...node('ct', 'CT'),
                            site: 'Calf',
                            siteLabel: 'C-tactile',
                        },
                        { ...node('ab', 'AB'), site: 'Calf', siteLabel: 'Aβ' },
                        node('drg', 'DRG'),
                        node('lamina', 'La'),
                        node('dcn', 'Dc'),
                    ],
                    edges: [
                        connection('ct', 'drg', 'C-tactile'),
                        connection('ab', 'drg', 'Aβ'),
                        connection('drg', 'lamina', 'C-tactile'),
                        connection('drg', 'dcn', 'Aβ'),
                    ],
                }}
            />
        )

        fireEvent.click(this.estimateToggle('C-tactile'))
        fireEvent.click(this.estimateToggle('Aβ'))

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            ['C-tactile[6]', 'CT → La[3]', 'Aβ[6]', 'AB → Dc[3]'],
            'Did not follow only its own stream through a shared structure!'
        )
    }

    @test()
    protected static async followsConnectionsThatCarryItsStreamAmongOthers() {
        this.renderExpanded(
            <SignalFlowGraph flow={this.streamedChain('CT', ['Aβ', 'CT'])} />
        )

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            ['CT[6]', 'S → Cx[6]', 'S → Re', 'Re → Cx', 'Total[3]'],
            'Did not follow connections that carry its stream among others!'
        )
    }

    @test()
    protected static async followsEveryStreamFromAStartWithoutOne() {
        this.renderExpanded(
            <SignalFlowGraph flow={this.streamedChain(undefined, ['Aβ'])} />
        )

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            ['S[6]', 'S → Re', 'Re → Cx', 'Total[3]'],
            'Did not follow every stream from a start without one!'
        )
    }

    private static streamedChain(
        start: string | undefined,
        stream: string[]
    ): Flow {
        const { edges } = this.chainFlow
        const [toRelay, toCortex] = edges

        return {
            nodes: [
                {
                    id: 'start',
                    label: 'S',
                    abbreviation: 'S',
                    ...(start ? { site: 'Skin', siteLabel: start } : {}),
                },
                ...this.flow.nodes.slice(1),
            ],
            edges: [
                { ...toRelay, source: 'start' },
                { ...toCortex, side: 'ipsilateral', stream },
            ],
        }
    }

    @test()
    protected static async leavesCrossingsToTheSameStructureOutOfRoutes() {
        const flow = this.chainFlow
        flow.edges.push({
            ...flow.edges[1],
            id: 'relay-across',
            source: 'relay',
            target: 'relay',
        })
        this.renderExpanded(<SignalFlowGraph flow={flow} />)

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            ['Receptor[6]', 'R → Re', 'Re → Cx crosses midline', 'Total[3]'],
            'Did not leave crossings to the same structure out of routes!'
        )
    }

    private static get streamFlow(): Flow {
        const fiber = {
            name: 'Slow',
            isMyelinated: false,
            minMps: 1,
            maxMps: 2,
        }
        const start = (
            id: string,
            abbreviation: string,
            site: string,
            siteLabel: string
        ) => ({ id, label: abbreviation, abbreviation, site, siteLabel })

        return {
            nodes: [
                start('ctCalf', 'CL', 'Calf', 'C-tactile'),
                start('abCalf', 'AL', 'Calf', 'Aβ'),
                start('ctCheek', 'CC', 'Cheek', 'C-tactile'),
                { id: 'relay', label: 'Relay', abbreviation: 'Re' },
            ],
            edges: ['ctCalf', 'abCalf', 'ctCheek'].map((source) => ({
                id: `${source}-relay`,
                source,
                target: 'relay',
                side: 'ipsilateral' as const,
                lengthCm: 20,
                fibers: [fiber],
            })),
        }
    }

    private static get branchingFlow(): Flow {
        const [toRelay, toCortex] = this.chainFlow.edges

        return {
            nodes: this.flow.nodes,
            edges: [toRelay, { ...toCortex, id: 'skip', source: 'receptor' }],
        }
    }

    private static get estimateRows() {
        const table = screen.getByRole('table', {
            name: /Conduction estimates/,
        })

        return [...table.querySelectorAll('tbody tr')].map((row) =>
            [...row.querySelectorAll<HTMLTableCellElement>('th, td')].map(
                (cell) =>
                    cell.colSpan > 1
                        ? `${cell.textContent}[${cell.colSpan}]`
                        : cell.textContent
            )
        )
    }

    private static get chainFlow(): Flow {
        return {
            nodes: this.flow.nodes,
            edges: [
                {
                    id: 'in',
                    source: 'receptor',
                    target: 'relay',
                    side: 'ipsilateral',
                    lengthCm: 20,
                    lengthEvidence: [
                        {
                            citation: 'Gray’s Anatomy, 42nd ed.',
                            species: 'human',
                            method: 'cadaver dissection',
                            basis: 'measured',
                            note: 'Typical adult value.',
                        },
                    ],
                    scalesWithHeight: true,
                    fibers: [
                        {
                            name: 'Slow',
                            isMyelinated: false,
                            minMps: 1,
                            maxMps: 2,
                            speedEvidence: [
                                {
                                    citation: 'Vallbo et al. 1999',
                                    doi: '10.1152/jn.1999.81.6.2753',
                                    url: 'https://example.org/vallbo',
                                    species: 'human',
                                    method: 'microneurography',
                                    basis: 'measured',
                                    verified: 'abstract',
                                },
                            ],
                        },
                    ],
                },
                {
                    id: 'up',
                    source: 'relay',
                    target: 'cortex',
                    side: 'contralateral',
                    lengthCm: 50,
                    scalesWithHeight: false,
                    fibers: [
                        {
                            name: 'Fast',
                            isMyelinated: true,
                            minMps: 10,
                            maxMps: 50,
                        },
                    ],
                },
            ],
        }
    }

    @test()
    protected static async offersNoReciprocalSettingWithoutReciprocals() {
        render(<SignalFlowGraph flow={this.detailedFlow} />)
        this.openSettings()

        assert.isEqualDeep(
            screen.queryAllByRole('checkbox', { name: /reciprocal/ }).length,
            0,
            'Offered a reciprocal setting without reciprocals!'
        )
    }

    @test()
    protected static async showsReciprocalConnectionsAtFirst() {
        render(<SignalFlowGraph flow={this.callosalFlow} />)
        this.openSettings()

        assert.isEqualDeep(
            [this.reciprocalToggle.checked, this.drawnEdgeSides],
            [
                true,
                ['in ipsilateral', 'across contralateral', 'out ipsilateral'],
            ],
            'Did not show reciprocal connections at first!'
        )
    }

    @test()
    protected static async drawsNoCrossingToTheSameStructureWithoutReciprocals() {
        this.renderWithoutReciprocals(this.callosalFlow)

        assert.isEqualDeep(
            this.drawnEdgeSides,
            ['in ipsilateral', 'out ipsilateral'],
            'Drew a crossing to the same structure without reciprocals!'
        )
    }

    @test()
    protected static async reachesOnlyOneSideWithoutReciprocals() {
        this.renderWithoutReciprocals(this.callosalFlow)
        fireEvent.click(this.inputToggle('Right'))

        assert.isEqualDeep(
            this.drawnOpacities('nodes'),
            [
                ['s1', { left: 1, right: 0.25 }],
                ['s2', { left: 1, right: 0.25 }],
                ['ig', { left: 1, right: 0.25 }],
            ],
            'Did not reach only one side without reciprocals!'
        )
    }

    @test()
    protected static async drawsReciprocalsAgainWhenTurnedBackOn() {
        this.renderWithoutReciprocals(this.callosalFlow)
        fireEvent.click(this.reciprocalToggle)

        assert.isEqualDeep(
            this.drawnEdgeSides,
            ['in ipsilateral', 'across contralateral', 'out ipsilateral'],
            'Did not draw reciprocals again when turned back on!'
        )
    }

    @test()
    protected static async drawsNeitherDirectionWithoutReciprocals() {
        this.renderWithoutReciprocals(
            this.reciprocalFlow('ipsilateral', 'ipsilateral')
        )

        assert.isEqualDeep(
            this.drawnEdgeSides,
            ['in ipsilateral'],
            'Drew a direction of a reciprocal connection!'
        )
    }

    @test()
    protected static async keepsAReturnToTheOtherSideWithoutReciprocals() {
        render(
            <SignalFlowGraph
                flow={this.reciprocalFlow('ipsilateral', 'contralateral')}
            />
        )
        this.openSettings()

        assert.isEqualDeep(
            screen.queryAllByRole('checkbox', { name: /reciprocal/ }).length,
            0,
            'Took a return to the other side for a reciprocal!'
        )
    }

    @test()
    protected static async keepsTheOneWayBranchOfABilateralConnection() {
        this.renderWithoutReciprocals(
            this.reciprocalFlow('bilateral', 'ipsilateral')
        )

        assert.isEqualDeep(
            this.drawnEdgeSides,
            ['in ipsilateral', 'there contralateral', 'on ipsilateral'],
            'Did not keep the one-way branch of a bilateral connection!'
        )
    }

    @test()
    protected static async dropsStructuresReachedOnlyThroughReciprocals() {
        this.renderWithoutReciprocals(
            this.reciprocalFlow('ipsilateral', 'ipsilateral')
        )

        assert.isEqualDeep(
            lastFakeLateralFlowGraphProps?.nodes.map(({ id }) => id),
            ['s1', 's2'],
            'Did not drop structures reached only through reciprocals!'
        )
    }

    @test()
    protected static async makesNoNewStartsWithoutReciprocals() {
        this.renderWithoutReciprocals(
            this.reciprocalFlow('ipsilateral', 'ipsilateral')
        )

        assert.isEqualDeep(
            screen
                .getAllByRole('checkbox')
                .map((box) => box.parentElement?.textContent),
            ['Left', 'Right', 's1', 'Show reciprocal connections'],
            'Made new starts without reciprocals!'
        )
    }

    @test()
    protected static async leavesReciprocalsOutOfEstimates() {
        const flow = this.reciprocalFlow('ipsilateral', 'ipsilateral')
        this.renderExpanded(
            <SignalFlowGraph
                flow={{
                    ...flow,
                    edges: flow.edges.map((edge) => ({
                        ...edge,
                        lengthCm: 10,
                        fibers: [
                            {
                                name: 'F',
                                isMyelinated: true,
                                minMps: 1,
                                maxMps: 1,
                            },
                        ],
                    })),
                }}
            />
        )
        this.openSettings()
        fireEvent.click(this.reciprocalToggle)

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            ['s1[6]', 's1 → s2', 'Total[3]'],
            'Did not leave reciprocals out of estimates!'
        )
    }

    private static renderWithoutReciprocals(flow: Flow) {
        render(<SignalFlowGraph flow={flow} />)
        this.openSettings()
        fireEvent.click(this.reciprocalToggle)
    }

    private static get reciprocalToggle() {
        return screen.getByRole('checkbox', {
            name: 'Show reciprocal connections',
        }) as HTMLInputElement
    }

    private static get drawnEdgeSides() {
        return lastFakeLateralFlowGraphProps?.edges.map(
            ({ id, side }) => `${id} ${side}`
        )
    }

    private static flowThrough(
        ...connections: [
            string,
            string,
            string,
            Flow['edges'][number]['side'],
        ][]
    ): Flow {
        const ids = new Set(
            connections.flatMap(([, source, target]) => [source, target])
        )

        return {
            nodes: [...ids].map((id) => ({ id, label: id, abbreviation: id })),
            edges: connections.map(([id, source, target, side]) => ({
                id,
                source,
                target,
                side,
            })),
        }
    }

    @test()
    protected static async keepsRoutesInsideTheirOwnFlow() {
        this.renderExpanded(<SignalFlowGraph flow={this.combinedFlow} />)

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            [
                'ear[6]',
                'ear → ig',
                'Total[3]',
                's1[6]',
                's1 → ig',
                'Total[3]',
                'ig[6]',
                'ig → toes',
                'Total[3]',
            ],
            'Did not keep routes inside their own flow!'
        )
    }

    @test()
    protected static async keepsTheStartsOfEachFlow() {
        render(<SignalFlowGraph flow={this.combinedFlow} />)
        this.openSettings()

        assert.isEqualDeep(
            screen
                .getAllByRole('checkbox')
                .map((box) => box.parentElement?.textContent),
            ['Left', 'Right', 'ear', 's1', 'ig'],
            'Did not keep the starts of each flow!'
        )
    }

    @test()
    protected static async reachesOnlyWhatItsOwnFlowDoes() {
        render(<SignalFlowGraph flow={this.combinedFlow} />)
        this.openSettings()
        fireEvent.click(screen.getByRole('checkbox', { name: 'ig' }))

        assert.isEqualDeep(
            lastFakeLateralFlowGraphProps?.nodes.map(({ id }) => id),
            ['ear', 's1', 'ig'],
            'Did not reach only what its own flow does!'
        )
    }

    @test()
    protected static async drawsEachFlowsConnectionsWithTheirOwnStreams() {
        render(<SignalFlowGraph flow={this.combinedFlow} />)
        const streams = lastFakeLateralFlowGraphProps!.edges.map(({ stream }) =>
            [stream].flat()
        )
        const [ear, touch, motor] = streams

        assert.isEqualDeep(
            [ear.length, touch, ear.filter((stream) => motor.includes(stream))],
            [1, ear, []],
            "Did not draw each flow's connections with their own streams!"
        )
    }

    @test()
    protected static async drawsStreamsOfAFlowApart() {
        const start = this.streamedChain('CT', ['CT', 'Aβ'])
        const other = this.flowThrough(['x', 'a', 'b', 'ipsilateral'])
        start.edges[0].stream = 'CT'
        render(
            <SignalFlowGraph
                flow={{
                    nodes: [...start.nodes, ...other.nodes],
                    edges: [...start.edges, ...other.edges],
                    parts: [start, other],
                }}
            />
        )
        const [first, second, third] = lastFakeLateralFlowGraphProps!.edges.map(
            ({ stream }) => [stream].flat()
        )

        assert.isEqualDeep(
            [
                first.length,
                second.length,
                second.includes(first[0]),
                second.includes(third[0]),
            ],
            [1, 2, true, false],
            'Did not draw streams of a flow apart!'
        )
    }

    @test()
    protected static async drawsASharedConnectionWithTheStreamsOfEachFlow() {
        const first = this.flowThrough(['x', 'a', 'b', 'ipsilateral'])
        const second = this.flowThrough(['x', 'a', 'b', 'ipsilateral'])
        render(<SignalFlowGraph flow={{ ...first, parts: [first, second] }} />)

        assert.isEqualDeep(
            [lastFakeLateralFlowGraphProps!.edges[0].stream].flat().length,
            2,
            'Did not draw a shared connection with the streams of each flow!'
        )
    }

    @test()
    protected static async showsASharedStartOnce() {
        const first = this.flowThrough(['x', 'a', 'b', 'ipsilateral'])
        const second = this.flowThrough(['x', 'a', 'b', 'ipsilateral'])
        render(<SignalFlowGraph flow={{ ...first, parts: [first, second] }} />)
        this.openSettings()

        assert.isEqualDeep(
            screen
                .getAllByRole('checkbox')
                .map((box) => box.parentElement?.textContent),
            ['Left', 'Right', 'a'],
            'Did not show a shared start once!'
        )
    }

    @test()
    protected static async listsARouteSharedByFlowsOnce() {
        const [first, second] = [this.chainFlow, this.chainFlow]
        this.renderExpanded(
            <SignalFlowGraph flow={{ ...first, parts: [first, second] }} />
        )

        assert.isEqualDeep(
            this.estimateRows.map(([first]) => first),
            ['Receptor[6]', 'R → Re', 'Re → Cx crosses midline', 'Total[3]'],
            'Did not list a route shared by flows once!'
        )
    }

    @test()
    protected static async dropsReciprocalsOfEachFlow() {
        const callosal = this.callosalFlow
        const other = this.flowThrough(['x', 'a', 'b', 'ipsilateral'])
        this.renderWithoutReciprocals({
            nodes: [...callosal.nodes, ...other.nodes],
            edges: [...callosal.edges, ...other.edges],
            parts: [callosal, other],
        })

        assert.isEqualDeep(
            this.drawnEdgeSides,
            ['in ipsilateral', 'out ipsilateral', 'x ipsilateral'],
            'Did not drop reciprocals of each flow!'
        )
    }

    private static get combinedFlow(): Flow {
        const parts = [
            this.flowThrough(
                ['tilt', 'ear', 'ig', 'ipsilateral'],
                ['touch', 's1', 'ig', 'ipsilateral']
            ),
            this.flowThrough(['motor', 'ig', 'toes', 'ipsilateral']),
        ].map((part) => ({
            ...part,
            edges: part.edges.map((edge) => ({
                ...edge,
                lengthCm: 10,
                fibers: [
                    { name: 'F', isMyelinated: true, minMps: 1, maxMps: 1 },
                ],
            })),
        }))

        return {
            nodes: ['ear', 's1', 'ig', 'toes'].map((id) => ({
                id,
                label: id,
                abbreviation: id,
            })),
            edges: parts.flatMap(({ edges }) => edges),
            parts,
        }
    }

    @test()
    protected static async offersToShowEachStructureOfEveryGroupOfSeveral() {
        render(<SignalFlowGraph flow={this.groupedFlow} />)
        this.openSettings()

        assert.isEqualDeep(
            this.groupToggleNames,
            ['Receptors'],
            'Did not offer to show each structure of every group of several!'
        )
    }

    @test()
    protected static async offersNoGroupListWithoutGroups() {
        render(<SignalFlowGraph flow={this.flow} />)
        this.openSettings()

        assert.isEqualDeep(
            screen.queryAllByRole('group', { name: 'Show each structure in' })
                .length,
            0,
            'Offered a group list without groups!'
        )
    }

    @test()
    protected static async collapsesNoGroupsAtFirst() {
        render(<SignalFlowGraph flow={this.groupedFlow} />)
        this.openSettings()

        assert.isEqualDeep(
            [
                this.groupToggle('Receptors').checked,
                lastFakeLateralFlowGraphProps?.collapsedGroups,
            ],
            [true, []],
            'Collapsed a group at first!'
        )
    }

    @test()
    protected static async collapsesAGroupWhenTurnedOff() {
        render(<SignalFlowGraph flow={this.groupedFlow} />)
        this.openSettings()
        fireEvent.click(this.groupToggle('Receptors'))

        assert.isEqualDeep(
            [
                this.groupToggle('Receptors').checked,
                lastFakeLateralFlowGraphProps?.collapsedGroups,
            ],
            [false, ['Receptors']],
            'Did not collapse a group when turned off!'
        )
    }

    @test()
    protected static async expandsAGroupWhenTurnedBackOn() {
        render(<SignalFlowGraph flow={this.groupedFlow} />)
        this.openSettings()
        fireEvent.click(this.groupToggle('Receptors'))
        fireEvent.click(this.groupToggle('Receptors'))

        assert.isEqualDeep(
            lastFakeLateralFlowGraphProps?.collapsedGroups,
            [],
            'Did not expand a group when turned back on!'
        )
    }

    @test()
    protected static async keepsOfferingACollapsedGroup() {
        render(<SignalFlowGraph flow={this.groupedFlow} />)
        this.openSettings()
        fireEvent.click(this.groupToggle('Receptors'))

        assert.isEqualDeep(
            this.groupToggleNames,
            ['Receptors'],
            'Did not keep offering a collapsed group!'
        )
    }

    @test()
    protected static async keepsEveryStructureForTheGraphToCollapse() {
        render(<SignalFlowGraph flow={this.groupedFlow} />)
        this.openSettings()
        fireEvent.click(this.groupToggle('Receptors'))

        assert.isEqualDeep(
            lastFakeLateralFlowGraphProps?.nodes.length,
            3,
            'Did not keep every structure for the graph to collapse!'
        )
    }

    @test()
    protected static async listsTheConnectionsOfAMergedOne() {
        render(<SignalFlowGraph flow={this.chainFlow} />)
        this.hoverMerged(['in-left-left', 'up-left-right'])

        assert.isEqualDeep(
            this.mergedLines,
            ['2 connections', 'R → Re', 'Re → Cx crosses midline'],
            'Did not list the connections of a merged one!'
        )
    }

    @test()
    protected static async showsTheDetailsOfALoneMergedConnection() {
        render(<SignalFlowGraph flow={this.chainFlow} />)
        this.hoverMerged(['in-left-left'])

        assert.isEqualDeep(
            this.tooltipLines[0],
            'Source: Receptor',
            'Did not show the details of a lone merged connection!'
        )
    }

    @test()
    protected static async listsOnlySoManyConnectionsOfAMergedOne() {
        const ids = Array.from({ length: 15 }, (_, index) => `e${index}`)
        const flow = this.flowThrough(
            ...ids.map((id): [string, string, string, 'ipsilateral'] => [
                id,
                `a${id}`,
                'b',
                'ipsilateral',
            ])
        )
        render(<SignalFlowGraph flow={flow} />)
        this.hoverMerged(ids.map((id) => `${id}-left-left`))

        assert.isEqualDeep(
            [
                this.mergedLines.length,
                this.mergedLines.at(0),
                this.mergedLines.at(-1),
            ],
            [14, '15 connections', 'and 3 more'],
            'Did not list only so many connections of a merged one!'
        )
    }

    private static get groupToggleNames() {
        const group = screen.getByRole('group', {
            name: 'Show each structure in',
        })

        return within(group)
            .getAllByRole('checkbox')
            .map((box) => box.parentElement?.textContent)
    }

    private static groupToggle(name: string) {
        return screen.getByRole('checkbox', { name }) as HTMLInputElement
    }

    private static hoverMerged(mergedEdgeIds: string[]) {
        act(() => {
            lastFakeLateralFlowGraphProps?.onEdgeMouseEnter?.(
                { clientX: 0, clientY: 0 } as React.MouseEvent,
                {
                    id: 'merged-a-left>b-right',
                    mergedEdgeIds,
                } as unknown as Edge
            )
        })
    }

    private static get mergedLines() {
        return [...screen.getByRole('tooltip').children].flatMap((child) =>
            child.children.length > 0
                ? [...child.children].map(({ textContent }) => textContent)
                : [child.textContent]
        )
    }

    private static get callosalFlow() {
        return this.flowThrough(
            ['in', 's1', 's2', 'ipsilateral'],
            ['across', 's2', 's2', 'contralateral'],
            ['out', 's2', 'ig', 'ipsilateral']
        )
    }

    private static reciprocalFlow(
        there: Flow['edges'][number]['side'],
        back: Flow['edges'][number]['side']
    ) {
        return this.flowThrough(
            ['in', 's1', 's2', 'ipsilateral'],
            ['there', 's2', 'ofc', there],
            ['back', 'ofc', 's2', back],
            ['on', 'ofc', 'pag', 'ipsilateral']
        )
    }

    @test()
    protected static async offersTheHeightInCentimetersInSettings() {
        render(<SignalFlowGraph flow={this.detailedFlow} heightCm={180} />)
        this.openSettings()

        assert.isEqual(
            this.heightField('cm').value,
            '180',
            'Did not offer the height in centimeters in settings!'
        )
    }

    @test()
    protected static async offersNoHeightWithoutLengths() {
        render(<SignalFlowGraph flow={this.flow} />)
        this.openSettings()

        assert.isTrue(
            screen.queryByLabelText('Height (cm)') === null,
            'Offered a height without lengths!'
        )
    }

    @test()
    protected static async reportsTheEnteredHeight() {
        const reported = this.renderReportingHeight('metric')

        fireEvent.change(this.heightField('cm'), { target: { value: '182' } })

        assert.isEqualDeep(
            reported,
            [182],
            'Did not report the entered height!'
        )
    }

    @test()
    protected static async reportsTheReferenceHeightForAnEmptyHeight() {
        const reported = this.renderReportingHeight('metric')

        fireEvent.change(this.heightField('cm'), { target: { value: '' } })

        assert.isEqualDeep(
            reported,
            [175],
            'Did not report the reference height for an empty height!'
        )
    }

    @test()
    protected static async offersTheHeightInFeetAndInchesWithImperialUnits() {
        this.renderReportingHeight('imperial')

        assert.isEqualDeep(
            [this.heightField('ft'), this.heightField('in')].map(
                (field) => field.value
            ),
            ['5', '9'],
            'Did not offer the height in feet and inches with imperial units!'
        )
    }

    @test()
    protected static async reportsAHeightInFeetAndInchesAsCentimeters() {
        const reported = this.renderReportingHeight('imperial')

        fireEvent.change(this.heightField('in'), { target: { value: '10' } })

        assert.isTrue(
            Math.abs(reported[0] - 177.8) < 0.01,
            'Did not report a height in feet and inches as centimeters!'
        )
    }

    @test()
    protected static async carriesTwelveInchesOverToTheNextFoot() {
        const reported = this.renderReportingHeight('imperial')

        fireEvent.change(this.heightField('in'), { target: { value: '12' } })

        assert.isTrue(
            Math.abs(reported[0] - 6 * 12 * 2.54) < 0.01,
            'Did not carry twelve inches over to the next foot!'
        )
    }

    private static renderReportingHeight(units: 'metric' | 'imperial') {
        const reported: number[] = []

        render(
            <SignalFlowGraph
                flow={this.detailedFlow}
                units={units}
                onHeightChange={(heightCm) => reported.push(heightCm)}
            />
        )
        this.openSettings()

        return reported
    }

    private static heightField(unit: 'cm' | 'ft' | 'in') {
        return screen.getByLabelText(`Height (${unit})`) as HTMLInputElement
    }

    private static get settingsButton() {
        return screen.getByRole('button', { name: 'Graph settings' })
    }

    private static openSettings() {
        if (this.settingsButton.getAttribute('aria-expanded') !== 'true') {
            fireEvent.click(this.settingsButton)
        }
    }

    private static unitChoice(name: 'Metric' | 'Imperial') {
        return screen.getByRole('radio', { name }) as HTMLInputElement
    }

    private static inputToggle(side: 'Left' | 'Right') {
        this.openSettings()

        return screen.getByRole('checkbox', {
            name: side,
        }) as HTMLInputElement
    }

    private static get flow(): Flow {
        return {
            nodes: [
                { id: 'receptor', label: 'Receptor', abbreviation: 'R' },
                { id: 'relay', label: 'Relay', abbreviation: 'Re' },
                { id: 'cortex', label: 'Cortex', abbreviation: 'Cx' },
            ],
            edges: [
                {
                    id: 'in',
                    source: 'receptor',
                    target: 'relay',
                    side: 'ipsilateral',
                },
                {
                    id: 'up',
                    source: 'relay',
                    target: 'cortex',
                    side: 'contralateral',
                },
                {
                    id: 'across',
                    source: 'cortex',
                    target: 'cortex',
                    side: 'bilateral',
                },
            ],
        }
    }
}
