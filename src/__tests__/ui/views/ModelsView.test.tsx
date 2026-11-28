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
