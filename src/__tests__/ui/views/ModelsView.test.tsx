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
                'Idfp',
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
    protected static async endsAtTheDorsalFundusOfThePosteriorInsula() {
        this.render()

        this.choose('Flow template', 'cTactileAfferent')

        assert.isEqualDeep(
            this.connectionsFrom(['vmpo', 'idfp']),
            ['vmpo → idfp · ipsilateral'],
            'Did not end at the dorsal fundus of the posterior insula!'
        )
    }

    @test()
    protected static async keepsTheHeightEnteredInTheGraphSettings() {
        this.render()
        this.choose('Flow template', 'cTactileAfferent')
        this.openGraphSettings()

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
    protected static async marksWhichCTPathwayFibersAreMyelinated() {
        this.render()

        this.choose('Flow template', 'cTactileAfferent')

        assert.isEqualDeep(
            this.latestModel.flow.edges.map(({ id, fibers = [] }) => [
                id,
                fibers.map(({ isMyelinated }) => isMyelinated),
            ]),
            [
                ['ctCheek-sp5c', [false]],
                ['ctForearm-spL1Cervical', [false]],
                ['ctCalf-spL1Lumbosacral', [false]],
                ['sp5c-vmpo', [true]],
                ['spL1Cervical-vmpo', [true]],
                ['spL1Lumbosacral-vmpo', [true]],
                ['vmpo-idfp', [true]],
            ],
            'Did not mark which CT pathway fibers are myelinated!'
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
            ['ctCheek-sp5c', 'sp5c-vmpo', 'vmpo-idfp'],
            'Did not keep head lengths from scaling with height!'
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
    protected static async asksForHeightOnlyInTheGraphSettings() {
        this.render()

        this.choose('Flow template', 'cTactileAfferent')

        assert.isNull(
            screen.queryByLabelText('Height (cm)'),
            'Asked for height outside the graph settings!'
        )
    }

    private static useImperialUnits() {
        this.choose('Flow template', 'cTactileAfferent')
        this.openGraphSettings()
        fireEvent.click(screen.getByRole('radio', { name: 'Imperial' }))
    }

    private static openGraphSettings() {
        fireEvent.click(screen.getByRole('button', { name: 'Graph settings' }))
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
