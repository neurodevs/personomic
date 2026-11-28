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
                'Fast fiber · myelinated · 30 m/s · 20 ms',
                'Slow fiber · unmyelinated · 1 m/s · 600 ms',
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

        assert.isNull(
            screen.queryByRole('checkbox', { name: 'Left' }),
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

        assert.isNull(
            screen.queryByRole('radiogroup', { name: 'Units' }),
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
                'Relay → Cortex · crosses midline',
                '≈ 24 in for someone 6\'11" tall',
                'Fast fiber · myelinated · 98 ft/s · 20 ms',
                'Slow fiber · unmyelinated · 3.3 ft/s · 600 ms',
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
            this.tooltipLines[1],
            '≈ 20 in, whatever the height',
            'Did not keep an unscaled length in imperial!'
        )
    }

    @test()
    protected static async showsNoEstimatesTableWithoutLengths() {
        render(<SignalFlowGraph flow={this.flow} />)

        assert.isNull(
            screen.queryByRole('table', { name: /Conduction estimates/ }),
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
            ['Connection', 'Fiber', 'Speed', 'Length', 'Time'],
            'Did not show single length and time columns!'
        )
    }

    @test()
    protected static async tabulatesEachStartingPointWithAverageSpeedsAndTotal() {
        render(<SignalFlowGraph flow={this.chainFlow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [
                ['Receptor[5]'],
                ['R → Re', 'Slow unmyelinated', '1.5 m/s', '20 cm', '133 ms'],
                [
                    'Re → Cx crosses midline',
                    'Fast myelinated',
                    '30 m/s',
                    '50 cm',
                    '17 ms',
                ],
                ['Total[3]', '70 cm', '150 ms'],
            ],
            'Did not tabulate each starting point with average speeds and a total!'
        )
    }

    @test()
    protected static async listsEachFiberOfAConnectionWithoutATotal() {
        render(<SignalFlowGraph flow={this.detailedFlow} />)

        assert.isEqualDeep(
            this.estimateRows,
            [
                ['Relay[5]'],
                [
                    'Re → Cx crosses midline',
                    'Fast fiber myelinated',
                    '30 m/s',
                    '50 cm',
                    '17 ms',
                ],
                ['Slow fiber unmyelinated', '1 m/s', '500 ms'],
            ],
            'Did not list each fiber of a connection without a total!'
        )
    }

    @test()
    protected static async tabulatesInImperialUnits() {
        render(<SignalFlowGraph flow={this.chainFlow} units="imperial" />)

        assert.isEqualDeep(
            this.estimateRows[1],
            ['R → Re', 'Slow unmyelinated', '4.9 ft/s', '8 in', '133 ms'],
            'Did not tabulate in imperial units!'
        )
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
                    scalesWithHeight: true,
                    fibers: [
                        {
                            name: 'Slow',
                            isMyelinated: false,
                            minMps: 1,
                            maxMps: 2,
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

        assert.isNull(
            screen.queryByLabelText('Height (cm)'),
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
