import { FakeLateralFlowGraph } from '@neurodevs/react-connectivity-graphs/build/exports.js'
import { test, assert } from '@neurodevs/node-tdd'
import { fireEvent, render, screen } from '@testing-library/react'
import React, { useState } from 'react'

import { setLateralFlowGraphComponent } from '../../../ui/components/SignalFlowGraph'
import ModelsView, { emptyModel, Model } from '../../../ui/views/ModelsView'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class ModelsViewTest extends AbstractPackageTest {
    private static latestModel: Model

    protected static async beforeEach() {
        await super.beforeEach()

        setLateralFlowGraphComponent(FakeLateralFlowGraph)
        this.latestModel = emptyModel
    }

    @test()
    protected static async showsOnlySignalFlow() {
        this.render()

        assert.isEqualDeep(
            screen
                .getAllByRole('heading', { level: 3 })
                .map((heading) => heading.textContent),
            ['Signal flow'],
            'Did not show only signal flow!'
        )
    }

    @test()
    protected static async saysThereIsNoSignalFlowYet() {
        this.render()

        assert.isTrue(
            screen.queryByText('No structures yet.') !== null,
            'Did not say there is no signal flow yet!'
        )
    }

    @test()
    protected static async addsTheCTactilePathwayFromTheTemplate() {
        this.render()

        this.choose('Flow template', 'cTactileAfferent')

        assert.isEqualDeep(
            this.latestModel.flow.nodes.map(({ abbreviation }) => abbreviation),
            [
                'CT (calf)',
                'SpL1 (L5/S1)',
                'CT (forearm)',
                'SpL1 (C6/C7)',
                'CT (cheek)',
                'Sp5C',
                'VMpo',
                'post-IC',
            ],
            'Did not add the C-tactile pathway from the template!'
        )
    }

    @test()
    protected static async routesEachCTSiteToItsFirstRelay() {
        this.render()

        this.choose('Flow template', 'cTactileAfferent')

        assert.isEqualDeep(
            this.connectionsFrom(['ctCheek', 'ctForearm', 'ctCalf']),
            [
                'ctCheek → sp5c · ipsilateral',
                'ctForearm → spL1Cervical · ipsilateral',
                'ctCalf → spL1Lumbosacral · ipsilateral',
            ],
            'Did not route each CT site to its first relay!'
        )
    }

    @test()
    protected static async crossesTheMidlineFromEachRelayToVMpo() {
        this.render()

        this.choose('Flow template', 'cTactileAfferent')

        assert.isEqualDeep(
            this.connectionsFrom(['sp5c', 'spL1Cervical', 'spL1Lumbosacral']),
            [
                'sp5c → vmpo · contralateral',
                'spL1Cervical → vmpo · contralateral',
                'spL1Lumbosacral → vmpo · contralateral',
            ],
            'Did not cross the midline from each relay to VMpo!'
        )
    }

    @test()
    protected static async endsAtThePosteriorInsula() {
        this.render()

        this.choose('Flow template', 'cTactileAfferent')

        assert.isEqualDeep(
            this.connectionsFrom(['vmpo', 'postIC']),
            ['vmpo → postIC · ipsilateral'],
            'Did not end at the posterior insula!'
        )
    }

    @test()
    protected static async keepsTheEnteredHeight() {
        this.render()
        this.choose('Flow template', 'cTactileAfferent')

        fireEvent.change(screen.getByLabelText('Height (cm)'), {
            target: { value: '182' },
        })

        assert.isEqual(
            this.latestModel.heightCm,
            182,
            'Did not keep the entered height!'
        )
    }

    @test()
    protected static async estimatesLengthAndFibersOfEveryCTConnection() {
        this.render()

        this.choose('Flow template', 'cTactileAfferent')

        assert.isTrue(
            this.latestModel.flow.edges.every(
                ({ lengthCm = 0, fibers = [] }) =>
                    lengthCm > 0 && fibers.length > 0
            ),
            'Did not estimate the length and fibers of every CT connection!'
        )
    }

    @test()
    protected static async keepsHeadLengthsFromScalingWithHeight() {
        this.render()

        this.choose('Flow template', 'cTactileAfferent')

        assert.isEqualDeep(
            this.latestModel.flow.edges
                .filter(({ scalesWithHeight }) => !scalesWithHeight)
                .map(({ id }) => id),
            ['ctCheek-sp5c', 'sp5c-vmpo', 'vmpo-postIC'],
            'Did not keep head lengths from scaling with height!'
        )
    }

    @test()
    protected static async asksForHeightOnlyWhenLengthsAreEstimated() {
        this.render()

        assert.isNull(
            screen.queryByLabelText('Height (cm)'),
            'Asked for height when no lengths were estimated!'
        )
    }

    @test()
    protected static async switchesToImperialFromTheGraphSettings() {
        this.render()

        this.useImperialUnits()

        assert.isEqual(
            this.latestModel.units,
            'imperial',
            'Did not switch to imperial from the graph settings!'
        )
    }

    @test()
    protected static async showsTheHeightInFeetAndInchesWithImperialUnits() {
        this.render()

        this.useImperialUnits()

        assert.isEqualDeep(
            [this.heightField('ft'), this.heightField('in')].map(
                (field) => field.value
            ),
            ['5', '9'],
            'Did not show the height in feet and inches with imperial units!'
        )
    }

    @test()
    protected static async keepsAHeightEnteredInFeetAndInchesAsCentimeters() {
        this.render()
        this.useImperialUnits()

        fireEvent.change(this.heightField('in'), { target: { value: '10' } })

        assert.isTrue(
            Math.abs(this.latestModel.heightCm - 177.8) < 0.01,
            'Did not keep a height entered in feet and inches as centimeters!'
        )
    }

    @test()
    protected static async carriesTwelveInchesOverToTheNextFoot() {
        this.render()
        this.useImperialUnits()

        fireEvent.change(this.heightField('in'), { target: { value: '12' } })

        assert.isEqualDeep(
            [this.heightField('ft'), this.heightField('in')].map(
                (field) => field.value
            ),
            ['6', '0'],
            'Did not carry twelve inches over to the next foot!'
        )
    }

    private static heightField(unit: 'ft' | 'in') {
        return screen.getByLabelText(`Height (${unit})`) as HTMLInputElement
    }

    private static useImperialUnits() {
        this.choose('Flow template', 'cTactileAfferent')
        fireEvent.click(screen.getByRole('button', { name: 'Graph settings' }))
        fireEvent.click(screen.getByRole('radio', { name: 'Imperial' }))
    }

    private static connectionsFrom(sources: string[]) {
        return this.latestModel.flow.edges
            .filter(({ source }) => sources.includes(source))
            .map(
                ({ source, target, side }) => `${source} → ${target} · ${side}`
            )
    }

    private static render() {
        const Harness: React.FC = () => {
            const [model, setModel] = useState<Model>(emptyModel)

            return (
                <ModelsView
                    model={model}
                    onModelChange={(next) => {
                        this.latestModel = next
                        setModel(next)
                    }}
                />
            )
        }

        render(<Harness />)
    }

    private static choose(label: string, value: string) {
        fireEvent.change(screen.getByRole('combobox', { name: label }), {
            target: { value },
        })
    }
}
