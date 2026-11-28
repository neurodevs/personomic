import {
    FakeLateralFlowGraph,
    lastFakeLateralFlowGraphProps,
    resetFakeLateralFlowGraphProps,
} from '@neurodevs/react-connectivity-graphs/build/exports.js'
import { test, assert } from '@neurodevs/node-tdd'
import { act, fireEvent, render, screen } from '@testing-library/react'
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
                nodes: lastFakeLateralFlowGraphProps?.nodes,
                edges: lastFakeLateralFlowGraphProps?.edges,
            },
            this.flow,
            'Did not draw the structures and connections on both sides!'
        )
    }

    @test()
    protected static async listsNoConnectionsBesideTheGraph() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isNull(
            screen.queryByRole('list'),
            'Listed connections beside the graph!'
        )
    }

    @test()
    protected static async leavesRoomAroundTheGraphForFullNames() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isTrue(
            (lastFakeLateralFlowGraphProps?.viewPadding ?? 0) >= 0.5,
            'Did not leave room around the graph for full names!'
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
    protected static async hidesEverythingWhenBothInputsAreOff() {
        render(<SignalFlowGraph flow={this.flow} />)

        fireEvent.click(this.inputToggle('Left'))
        fireEvent.click(this.inputToggle('Right'))

        const dimmed = { left: 0.25, right: 0.25 }
        const hidden = { left: 0, right: 0 }

        assert.isEqualDeep(
            {
                nodes: this.drawnOpacities('nodes'),
                edges: this.drawnOpacities('edges'),
            },
            {
                nodes: [
                    ['receptor', dimmed],
                    ['relay', dimmed],
                    ['cortex', dimmed],
                ],
                edges: [
                    ['in', hidden],
                    ['up', hidden],
                    ['across', hidden],
                ],
            },
            'Did not hide everything when both inputs were off!'
        )
    }

    @test()
    protected static async explainsTheTogglesAsWhereSignalsStart() {
        render(<SignalFlowGraph flow={this.flow} />)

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
                'Relay → Cortex · crosses midline',
                '≈ 60 cm for someone 210 cm tall',
                'Fast fiber · 10–50 m/s · 12–60 ms',
                'Slow fiber · 1 m/s · 600 ms',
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
            this.tooltipLines[1],
            '≈ 50 cm, whatever the height',
            'Did not keep a length that does not scale with height!'
        )
    }

    @test()
    protected static async namesAHoveredConnectionWithoutDetails() {
        render(<SignalFlowGraph flow={this.flow} />)

        this.hoverConnection('in-right-right')

        assert.isEqualDeep(
            this.tooltipLines,
            ['Receptor → Relay · same side'],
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

        assert.isNull(
            screen.queryByRole('tooltip'),
            'Did not hide the details after leaving the connection!'
        )
    }

    private static hoverConnection(drawnId: string) {
        act(() => {
            lastFakeLateralFlowGraphProps?.onEdgeMouseEnter?.(
                { clientX: 0, clientY: 0 } as React.MouseEvent,
                { id: drawnId } as Edge
            )
        })
    }

    private static drawnOpacities(kind: 'nodes' | 'edges') {
        return (lastFakeLateralFlowGraphProps?.[kind] ?? []).map(
            ({ id, opacity }) => [id, opacity]
        )
    }

    private static get tooltipLines() {
        return [...screen.getByRole('tooltip').children].map(
            (line) => line.textContent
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
                        { name: 'Fast fiber', minMps: 10, maxMps: 50 },
                        { name: 'Slow fiber', minMps: 1, maxMps: 1 },
                    ],
                },
            ],
        }
    }

    private static inputToggle(side: 'Left' | 'Right') {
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
