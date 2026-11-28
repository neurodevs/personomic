import {
    FakeLateralFlowGraph,
    lastFakeLateralFlowGraphProps,
    resetFakeLateralFlowGraphProps,
} from '@neurodevs/react-connectivity-graphs/build/exports.js'
import { test, assert } from '@neurodevs/node-tdd'
import { fireEvent, render, screen } from '@testing-library/react'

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
    protected static async hidesNothingWhileBothInputsAreOn() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isEqualDeep(
            [this.hiddenConnections, this.dimmedStructures],
            [[], []],
            'Hid something while both inputs were on!'
        )
    }

    @test()
    protected static async hidesThePathOfATurnedOffInputOnBothSides() {
        render(<SignalFlowGraph flow={this.flow} />)

        fireEvent.click(this.inputToggle('Left'))

        assert.isEqualDeep(
            {
                hidden: this.hiddenConnections,
                dimmed: this.dimmedStructures,
            },
            {
                hidden: ['in-left-left', 'up-left-right'],
                dimmed: ['receptor-left', 'relay-left'],
            },
            'Did not hide the path of a turned off input on both sides!'
        )
    }

    @test()
    protected static async hidesEverythingWhenBothInputsAreOff() {
        render(<SignalFlowGraph flow={this.flow} />)

        fireEvent.click(this.inputToggle('Left'))
        fireEvent.click(this.inputToggle('Right'))

        assert.isEqualDeep(
            {
                hidden: this.hiddenConnections,
                dimmed: this.dimmedStructures,
            },
            {
                hidden: [
                    'in-left-left',
                    'in-right-right',
                    'up-left-right',
                    'up-right-left',
                    'across-left-left',
                    'across-left-right',
                    'across-right-right',
                    'across-right-left',
                ],
                dimmed: [
                    'receptor-left',
                    'receptor-right',
                    'relay-left',
                    'relay-right',
                    'cortex-left',
                    'cortex-right',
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

    private static inputToggle(side: 'Left' | 'Right') {
        return screen.getByRole('checkbox', {
            name: side,
        }) as HTMLInputElement
    }

    private static get hiddenConnections() {
        return this.idsIn('data-hidden-connections')
    }

    private static get dimmedStructures() {
        return this.idsIn('data-dimmed-structures')
    }

    private static idsIn(attribute: string) {
        const value = document
            .querySelector('.signal-flow')!
            .getAttribute(attribute)!

        return value.split(' ').filter(Boolean)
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
