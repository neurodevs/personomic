import { FakeLateralFlowGraph } from '@neurodevs/react-connectivity-graphs/build/exports.js'
import { test, assert } from '@neurodevs/node-tdd'
import { act, fireEvent, render, screen } from '@testing-library/react'
import React, { useState } from 'react'

import FakeWebSocket from '../../../testDoubles/WebSocket/FakeWebSocket'
import { setLateralFlowGraphComponent } from '../../../ui/components/SignalFlowGraph'
import { setWebSocketComponent } from '../../../ui/components/StreamMonitor'
import ModelsView, { emptyModel, Model } from '../../../ui/views/ModelsView'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class ModelsViewTest extends AbstractPackageTest {
    private static latestModel: Model

    protected static async beforeEach() {
        await super.beforeEach()

        setLateralFlowGraphComponent(FakeLateralFlowGraph)
        setWebSocketComponent(FakeWebSocket as any)
        FakeWebSocket.resetTestDouble()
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
    protected static async offersFlowTemplatesRightBelowTheDescription() {
        this.render()

        const description = screen.getByText(/How a signal is thought/)
        const menu = screen.getByRole('combobox', { name: 'Flow template' })

        assert.isTrue(
            description.nextElementSibling?.contains(menu),
            'Did not offer flow templates right below the description!'
        )
    }

    @test()
    protected static async asksTheOrchestratorForFlowTemplates() {
        this.render()

        act(() => this.orchestratorSocket.open())

        assert.isEqualDeep(
            JSON.parse(FakeWebSocket.callsToSend.at(-1)?.data as string),
            { command: 'listFlowTemplates' },
            'Did not ask the orchestrator for flow templates!'
        )
    }

    @test()
    protected static async offersTheFlowTemplatesFromTheFolder() {
        this.render()

        this.receiveTemplates()

        assert.isEqualDeep(
            this.templateOptionNames,
            ['Use a flow template…', 'Demo pathway', 'Second pathway'],
            'Did not offer the flow templates from the folder!'
        )
    }

    @test()
    protected static async namesATemplateWithoutATextNameAfterItsFile() {
        this.render()

        this.receiveTemplates([
            {
                fileName: 'unnamed.json',
                template: { schemaVersion: 1, name: 5, flow: this.flow },
            },
        ])

        assert.isEqualDeep(
            this.templateOptionNames,
            ['Use a flow template…', 'unnamed.json'],
            'Did not name a template without a text name after its file!'
        )
    }

    @test()
    protected static async usesTheChosenTemplatesFlow() {
        this.render()
        this.receiveTemplates()

        this.choose('Flow template', 'demo.json')

        assert.isEqualDeep(
            this.latestModel.flow,
            this.flow,
            "Did not use the chosen template's flow!"
        )
    }

    @test()
    protected static async listsATemplatesFlowsInTheirOwnSubsection() {
        this.renderWithSplitTemplate()

        const subsection = screen.getByRole('group', { name: 'Touch' })

        assert.isEqualDeep(
            [...subsection.querySelectorAll('option')].map(
                ({ textContent }) => textContent
            ),
            ['Slow touch', 'Fast touch', 'Combined'],
            "Did not list a template's flows in their own subsection!"
        )
    }

    @test()
    protected static async listsATemplateWithoutFlowsOutsideSubsections() {
        this.renderWithSplitTemplate()

        const option = screen.getByRole('option', { name: 'Demo pathway' })

        assert.isEqual(
            option.parentElement?.tagName,
            'SELECT',
            'Did not list a template without flows outside subsections!'
        )
    }

    @test()
    protected static async usesOnlyTheChosenFlowOfATemplate() {
        this.renderWithSplitTemplate()

        this.chooseOption('Fast touch')

        assert.isEqualDeep(
            this.latestModel.flow,
            {
                nodes: this.splitFlow.nodes.filter(({ id }) => id !== 'slow'),
                edges: this.splitFlow.edges.filter(
                    ({ stream }) => stream === 'Fast'
                ),
            },
            'Did not use only the chosen flow of a template!'
        )
    }

    @test()
    protected static async combinesTheFlowsOfATemplate() {
        this.renderWithSplitTemplate()

        this.chooseOption('Combined')

        assert.isEqualDeep(
            this.latestModel.flow,
            this.splitFlow,
            'Did not combine the flows of a template!'
        )
    }

    @test()
    protected static async skipsTheFlowsOfATemplateItCannotRead() {
        this.renderWithSplitTemplate([
            { name: 'No stream' },
            { name: 5, stream: 'Slow' },
            'flow',
            { name: 'Not in the template', stream: 'Other' },
            { name: 'Slow touch', stream: 'Slow' },
        ])

        assert.isEqualDeep(
            this.templateOptionNames,
            ['Use a flow template…', 'Demo pathway', 'Slow touch', 'Combined'],
            'Did not skip the flows of a template it could not read!'
        )
    }

    @test()
    protected static async listsATemplateWithoutReadableFlowsByItsName() {
        this.renderWithSplitTemplate('flows')

        assert.isEqualDeep(
            this.templateOptionNames,
            ['Use a flow template…', 'Demo pathway', 'Touch'],
            'Did not list a template without readable flows by its name!'
        )
    }

    private static renderWithSplitTemplate(
        flows: unknown = [
            { name: 'Slow touch', stream: 'Slow' },
            { name: 'Fast touch', stream: 'Fast' },
        ]
    ) {
        this.render()
        this.receiveTemplates([
            this.templateFiles[0],
            {
                fileName: 'touch.json',
                template: {
                    schemaVersion: 1,
                    name: 'Touch',
                    flow: this.splitFlow,
                    flows,
                },
            },
        ])
    }

    private static chooseOption(name: string) {
        const option = screen.getByRole('option', { name }) as HTMLOptionElement
        this.choose('Flow template', option.value)
    }

    private static get splitFlow() {
        const node = (id: string) => ({ id, label: id, abbreviation: id })
        const edge = (source: string, target: string, stream: string) => ({
            id: `${source}-${target}`,
            source,
            target,
            side: 'ipsilateral' as const,
            stream,
        })

        return {
            nodes: [node('slow'), node('fast'), node('ganglion')],
            edges: [
                edge('slow', 'ganglion', 'Slow'),
                edge('fast', 'ganglion', 'Fast'),
            ],
        }
    }

    @test()
    protected static async skipsStructuresAndConnectionsItCannotRead() {
        this.render()
        this.receiveTemplates([
            {
                fileName: 'odd.json',
                template: {
                    schemaVersion: 1,
                    name: 'Odd',
                    flow: {
                        nodes: [...this.flow.nodes, { id: 7 }, 'node'],
                        edges: [
                            ...this.flow.edges,
                            { id: 'x', source: 'a', target: 'b', side: 'up' },
                            null,
                        ],
                    },
                },
            },
        ])

        this.choose('Flow template', 'odd.json')

        assert.isEqualDeep(
            this.latestModel.flow,
            this.flow,
            'Did not skip structures and connections it could not read!'
        )
    }

    @test()
    protected static async readsConnectionStreams() {
        const flow = this.flow
        const streamed = {
            ...flow,
            edges: flow.edges.map((edge) => ({ ...edge, stream: 'Aβ' })),
        }
        this.receiveFlow(streamed)

        assert.isEqualDeep(
            this.latestModel.flow,
            streamed,
            'Did not read connection streams!'
        )
    }

    @test()
    protected static async skipsConnectionStreamsItCannotRead() {
        const flow = this.flow
        this.receiveFlow({
            ...flow,
            edges: flow.edges.map((edge) => ({ ...edge, stream: 4 })),
        })

        assert.isEqualDeep(
            this.latestModel.flow,
            flow,
            'Did not skip connection streams it could not read!'
        )
    }

    @test()
    protected static async readsStructureGroups() {
        const flow = this.flow
        const grouped = {
            ...flow,
            nodes: flow.nodes.map((node) => ({ ...node, group: 'Periphery' })),
        }
        this.receiveFlow(grouped)

        assert.isEqualDeep(
            this.latestModel.flow,
            grouped,
            'Did not read structure groups!'
        )
    }

    @test()
    protected static async readsStartingSites() {
        const flow = this.flow
        const sited = {
            ...flow,
            nodes: flow.nodes.map((node) => ({
                ...node,
                site: 'Forearm',
                siteLabel: 'CT',
            })),
        }
        this.receiveFlow(sited)

        assert.isEqualDeep(
            this.latestModel.flow,
            sited,
            'Did not read starting sites!'
        )
    }

    @test()
    protected static async skipsStartingSitesItCannotRead() {
        const flow = this.flow
        this.receiveFlow({
            ...flow,
            nodes: flow.nodes.map((node) => ({
                ...node,
                site: 3,
                siteLabel: ['CT'],
            })),
        })

        assert.isEqualDeep(
            this.latestModel.flow,
            flow,
            'Did not skip starting sites it could not read!'
        )
    }

    @test()
    protected static async skipsStructureGroupsItCannotRead() {
        const flow = this.flow
        this.receiveFlow({
            ...flow,
            nodes: flow.nodes.map((node) => ({ ...node, group: 7 })),
        })

        assert.isEqualDeep(
            this.latestModel.flow,
            flow,
            'Did not skip structure groups it could not read!'
        )
    }

    private static receiveFlow(flow: unknown) {
        this.render()
        this.receiveTemplates([
            {
                fileName: 'grouped.json',
                template: { schemaVersion: 1, name: 'Grouped', flow },
            },
        ])
        this.choose('Flow template', 'grouped.json')
    }

    @test()
    protected static async readsLengthsThatDifferBySide() {
        const flow = this.flow
        const sided = {
            ...flow,
            edges: [{ ...flow.edges[0], lengthCm: { left: 36, right: 24 } }],
        }
        this.render()
        this.receiveTemplates([
            {
                fileName: 'sided.json',
                template: { schemaVersion: 1, name: 'Sided', flow: sided },
            },
        ])

        this.choose('Flow template', 'sided.json')

        assert.isEqualDeep(
            this.latestModel.flow,
            sided,
            'Did not read lengths that differ by side!'
        )
    }

    @test()
    protected static async skipsSideLengthsItCannotRead() {
        const flow = this.flow
        const { lengthCm: _, ...withoutLength } = flow.edges[0]
        this.render()
        this.receiveTemplates([
            {
                fileName: 'odd.json',
                template: {
                    schemaVersion: 1,
                    name: 'Odd',
                    flow: {
                        ...flow,
                        edges: [{ ...flow.edges[0], lengthCm: { left: 36 } }],
                    },
                },
            },
        ])

        this.choose('Flow template', 'odd.json')

        assert.isEqualDeep(
            this.latestModel.flow.edges,
            [withoutLength],
            'Did not skip side lengths it could not read!'
        )
    }

    @test()
    protected static async skipsEvidenceItCannotRead() {
        const flow = this.flow
        const [connection] = flow.edges
        const unreadable = [
            { basis: 'measured' },
            { citation: 'No basis' },
            { citation: 'Odd basis', basis: 'guessed' },
            'text',
        ]
        this.render()
        this.receiveTemplates([
            {
                fileName: 'odd.json',
                template: {
                    schemaVersion: 1,
                    name: 'Odd',
                    flow: {
                        ...flow,
                        edges: [
                            {
                                ...connection,
                                lengthEvidence: [
                                    ...connection.lengthEvidence,
                                    ...unreadable,
                                ],
                                fibers: [
                                    {
                                        ...connection.fibers[0],
                                        speedEvidence: [
                                            ...connection.fibers[0]
                                                .speedEvidence,
                                            ...unreadable,
                                        ],
                                    },
                                ],
                            },
                        ],
                    },
                },
            },
        ])

        this.choose('Flow template', 'odd.json')

        assert.isEqualDeep(
            this.latestModel.flow,
            this.flow,
            'Did not skip evidence it could not read!'
        )
    }

    @test()
    protected static async saysWhenTheOrchestratorIsUnreachable() {
        this.render()

        act(() => this.orchestratorSocket.dropConnection())

        assert.isEqual(
            screen.getByRole('alert').textContent,
            'Could not reach the orchestrator. Start it with `yarn run.orchestrator`.',
            'Did not say when the orchestrator is unreachable!'
        )
    }

    @test()
    protected static async saysWhereToAddTemplatesWhenThereAreNone() {
        this.render()

        this.receiveTemplates([])

        assert.isTrue(
            screen.queryByText(
                'Add flow templates as JSON files in ~/Personomic/Models.'
            ) !== null,
            'Did not say where to add templates when there are none!'
        )
    }

    @test()
    protected static async keepsTheHeightEnteredInTheGraphSettings() {
        this.renderWithDemoFlow()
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
    protected static async switchesToImperialFromTheGraphSettings() {
        this.renderWithDemoFlow()
        this.openGraphSettings()

        fireEvent.click(screen.getByRole('radio', { name: 'Imperial' }))

        assert.isEqual(
            this.latestModel.units,
            'imperial',
            'Did not switch to imperial from the graph settings!'
        )
    }

    @test()
    protected static async asksForHeightOnlyInTheGraphSettings() {
        this.renderWithDemoFlow()

        assert.isTrue(
            screen.queryByLabelText('Height (cm)') === null,
            'Asked for height outside the graph settings!'
        )
    }

    private static renderWithDemoFlow() {
        this.render()
        this.receiveTemplates()
        this.choose('Flow template', 'demo.json')
    }

    private static receiveTemplates(templates: object[] = this.templateFiles) {
        act(() => this.orchestratorSocket.receive({ templates }))
    }

    private static get templateFiles() {
        return [
            {
                fileName: 'demo.json',
                template: {
                    schemaVersion: 1,
                    name: 'Demo pathway',
                    flow: this.flow,
                },
            },
            {
                fileName: 'second.json',
                template: {
                    schemaVersion: 1,
                    name: 'Second pathway',
                    flow: { nodes: [], edges: [] },
                },
            },
        ]
    }

    private static get flow() {
        return {
            nodes: [
                { id: 'skin', label: 'Skin receptor', abbreviation: 'Skin' },
                { id: 'cord', label: 'Spinal cord', abbreviation: 'Cord' },
            ],
            edges: [
                {
                    id: 'skin-cord',
                    source: 'skin',
                    target: 'cord',
                    side: 'ipsilateral' as const,
                    lengthCm: 60,
                    lengthEvidence: [
                        {
                            citation: 'Skeleton study 2020',
                            basis: 'measured' as const,
                        },
                    ],
                    scalesWithHeight: true,
                    fibers: [
                        {
                            name: 'Afferent',
                            isMyelinated: true,
                            minMps: 40,
                            maxMps: 60,
                            speedEvidence: [
                                {
                                    citation: 'Textbook 2019',
                                    doi: '10.1/x',
                                    url: 'https://example.org',
                                    species: 'human',
                                    method: 'nerve conduction',
                                    basis: 'derived' as const,
                                    note: 'From latency.',
                                    verified: 'full text' as const,
                                },
                            ],
                        },
                    ],
                },
            ],
        }
    }

    private static get templateOptionNames() {
        const select = screen.getByRole('combobox', {
            name: 'Flow template',
        }) as HTMLSelectElement

        return [...select.options].map((option) => option.textContent)
    }

    private static get orchestratorSocket() {
        return FakeWebSocket.instances.at(-1)!
    }

    private static openGraphSettings() {
        fireEvent.click(screen.getByRole('button', { name: 'Graph settings' }))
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
