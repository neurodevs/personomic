import { FakeLateralFlowGraph } from '@neurodevs/react-connectivity-graphs/build/exports.js'
import { test, assert } from '@neurodevs/node-tdd'
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from '@testing-library/react'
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
        const menu = this.flowMenu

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
            this.flowNames,
            ['Demo pathway', 'Second pathway'],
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
            this.flowNames,
            ['unnamed.json'],
            'Did not name a template without a text name after its file!'
        )
    }

    @test()
    protected static async usesTheChosenTemplatesFlow() {
        this.render()
        this.receiveTemplates()

        this.chooseFlow('Demo pathway')

        assert.isEqualDeep(
            this.latestModel.flow,
            this.flow,
            "Did not use the chosen template's flow!"
        )
    }

    @test()
    protected static async keepsTheFlowListClosedAtFirst() {
        this.renderWithSplitTemplate()

        assert.isTrue(
            this.openFlowList === null,
            'Did not keep the flow list closed at first!'
        )
    }

    @test()
    protected static async saysWhenNoFlowIsShown() {
        this.renderWithSplitTemplate()

        assert.isEqual(
            this.flowMenu.textContent,
            'Use a flow template…',
            'Did not say when no flow is shown!'
        )
    }

    @test()
    protected static async namesTheShownFlowInTheMenu() {
        this.renderWithSplitTemplate()
        this.chooseFlow('Fast touch')

        assert.isEqual(
            this.flowMenu.textContent,
            'Fast touch',
            'Did not name the shown flow in the menu!'
        )
    }

    @test()
    protected static async saysWhenMultipleFlowsAreSelected() {
        this.renderWithSplitTemplate()
        this.chooseFlow('Fast touch')
        this.chooseFlow('Add Slow touch')

        assert.isEqual(
            this.flowMenu.textContent,
            'Multiple selected',
            'Did not say when multiple flows are selected!'
        )
    }

    @test()
    protected static async opensTheFlowListFromTheMenu() {
        this.renderWithSplitTemplate()
        fireEvent.click(this.flowMenu)

        assert.isTrue(
            this.openFlowList !== null,
            'Did not open the flow list from the menu!'
        )
    }

    @test()
    protected static async closesTheFlowListFromTheMenu() {
        this.renderWithSplitTemplate()
        fireEvent.click(this.flowMenu)
        fireEvent.click(this.flowMenu)

        assert.isTrue(
            this.openFlowList === null,
            'Did not close the flow list from the menu!'
        )
    }

    @test()
    protected static async keepsTheFlowListOpenAfterAFlowIsChosen() {
        this.renderWithSplitTemplate()
        this.chooseFlow('Fast touch')

        assert.isTrue(
            this.openFlowList !== null,
            'Did not keep the flow list open after choosing!'
        )
    }

    @test()
    protected static async closesTheFlowListOnEscape() {
        this.renderWithSplitTemplate()
        fireEvent.click(this.flowMenu)
        fireEvent.keyDown(document.body, { key: 'Escape' })

        assert.isTrue(
            this.openFlowList === null,
            'Did not close the flow list on Escape!'
        )
    }

    @test()
    protected static async returnsFocusToTheMenuOnEscape() {
        this.renderWithSplitTemplate()
        fireEvent.click(this.flowMenu)
        fireEvent.keyDown(document.body, { key: 'Escape' })

        assert.isTrue(
            document.activeElement === this.flowMenu,
            'Did not return focus to the menu on Escape!'
        )
    }

    @test()
    protected static async closesTheFlowListOnAPressOutsideIt() {
        this.renderWithSplitTemplate()
        fireEvent.click(this.flowMenu)
        fireEvent.pointerDown(document.body)

        assert.isTrue(
            this.openFlowList === null,
            'Did not close the flow list on a press outside it!'
        )
    }

    @test()
    protected static async keepsTheFlowListOpenOnAPressInsideIt() {
        this.renderWithSplitTemplate()
        fireEvent.pointerDown(this.flowList)

        assert.isTrue(
            this.openFlowList !== null,
            'Did not keep the flow list open on a press inside it!'
        )
    }

    @test()
    protected static async offersNoFlowListWithoutTemplates() {
        this.render()

        this.receiveTemplates([])

        assert.isTrue(
            (this.flowMenu as HTMLButtonElement).disabled,
            'Offered a flow list without templates!'
        )
    }

    @test()
    protected static async listsATemplatesFlowsInTheirOwnSubsection() {
        this.renderWithSplitTemplate()

        assert.isEqualDeep(
            within(this.subsection)
                .getAllByRole('button')
                .map(({ textContent }) => textContent),
            ['Slow touch', 'Fast touch'],
            "Did not list a template's flows in their own subsection!"
        )
    }

    @test()
    protected static async listsATemplateWithoutFlowsOutsideSubsections() {
        this.renderWithSplitTemplate()

        assert.isTrue(
            within(this.subsection).queryByRole('button', {
                name: 'Demo pathway',
            }) === null,
            'Did not list a template without flows outside subsections!'
        )
    }

    @test()
    protected static async usesOnlyTheChosenFlowOfATemplate() {
        this.renderWithSplitTemplate()

        this.chooseFlow('Fast touch')

        assert.isEqualDeep(
            this.latestModel.flow,
            this.onlyStream('Fast'),
            'Did not use only the chosen flow of a template!'
        )
    }

    @test()
    protected static async marksNoFlowAsShownAtFirst() {
        this.renderWithSplitTemplate()

        assert.isEqualDeep(
            this.shownFlowNames,
            [],
            'Did not mark no flow as shown at first!'
        )
    }

    @test()
    protected static async marksTheChosenFlowAsShown() {
        this.renderWithSplitTemplate()

        this.chooseFlow('Fast touch')

        assert.isEqualDeep(
            this.shownFlowNames,
            ['Fast touch'],
            'Did not mark the chosen flow as shown!'
        )
    }

    @test()
    protected static async offersNoAddOrRemoveButtonsBeforeAFlowIsChosen() {
        this.renderWithSplitTemplate()

        assert.isEqualDeep(
            this.addAndRemoveNames,
            [],
            'Offered add or remove buttons before a flow was chosen!'
        )
    }

    @test()
    protected static async offersToAddOrRemoveEveryFlowOnceOneIsChosen() {
        this.renderWithSplitTemplate()

        this.chooseFlow('Slow touch')

        assert.isEqualDeep(
            this.addAndRemoveNames,
            ['Add Demo pathway', 'Remove Slow touch', 'Add Fast touch'],
            'Did not offer to add or remove every flow once one is chosen!'
        )
    }

    @test()
    protected static async offersNoAddOrRemoveButtonsForALoneFlow() {
        this.render()
        this.receiveTemplates([this.templateFiles[0]])

        this.chooseFlow('Demo pathway')

        assert.isEqualDeep(
            this.addAndRemoveNames,
            [],
            'Offered add or remove buttons for a lone flow!'
        )
    }

    @test()
    protected static async combinesAddedFlowsInTheTemplatesOrder() {
        this.renderWithSplitTemplate()
        this.chooseFlow('Fast touch')

        this.chooseFlow('Add Slow touch')

        assert.isEqualDeep(
            [this.latestModel.flow, this.shownFlowNames],
            [this.splitFlow, ['Slow touch', 'Fast touch']],
            "Did not combine added flows in the template's order!"
        )
    }

    @test()
    protected static async removesAFlowFromTheShownOnes() {
        this.renderWithSplitTemplate()
        this.chooseFlow('Fast touch')
        this.chooseFlow('Add Slow touch')

        this.chooseFlow('Remove Fast touch')

        assert.isEqualDeep(
            [this.latestModel.flow, this.shownFlowNames],
            [this.onlyStream('Slow'), ['Slow touch']],
            'Did not remove a flow from the shown ones!'
        )
    }

    @test()
    protected static async showsNothingOnceTheLastFlowIsRemoved() {
        this.renderWithSplitTemplate()
        this.chooseFlow('Fast touch')

        this.chooseFlow('Remove Fast touch')

        assert.isEqualDeep(
            [
                this.latestModel.flow,
                this.shownFlowNames,
                this.addAndRemoveNames,
            ],
            [emptyModel.flow, [], []],
            'Did not show nothing once the last flow was removed!'
        )
    }

    @test()
    protected static async replacesCombinedFlowsWhenANameIsChosen() {
        this.renderWithSplitTemplate()
        this.chooseFlow('Fast touch')
        this.chooseFlow('Add Slow touch')

        this.chooseFlow('Demo pathway')

        assert.isEqualDeep(
            [this.latestModel.flow, this.shownFlowNames],
            [this.flow, ['Demo pathway']],
            'Did not replace combined flows when a name was chosen!'
        )
    }

    @test()
    protected static async remembersTheShownFlowsInTheModel() {
        this.renderWithSplitTemplate()
        this.chooseFlow('Fast touch')
        cleanup()

        this.render(this.latestModel)
        this.receiveTemplates(this.splitTemplateFiles())

        assert.isEqualDeep(
            [this.shownFlowNames, this.addAndRemoveNames],
            [
                ['Fast touch'],
                ['Add Demo pathway', 'Add Slow touch', 'Remove Fast touch'],
            ],
            'Did not remember the shown flows in the model!'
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
            this.flowNames,
            ['Demo pathway', 'Slow touch'],
            'Did not skip the flows of a template it could not read!'
        )
    }

    @test()
    protected static async listsATemplateWithoutReadableFlowsByItsName() {
        this.renderWithSplitTemplate('flows')

        assert.isEqualDeep(
            this.flowNames,
            ['Demo pathway', 'Touch'],
            'Did not list a template without readable flows by its name!'
        )
    }

    private static renderWithSplitTemplate(flows?: unknown) {
        this.render()
        this.receiveTemplates(this.splitTemplateFiles(flows))
    }

    private static splitTemplateFiles(
        flows: unknown = [
            { name: 'Slow touch', stream: 'Slow' },
            { name: 'Fast touch', stream: 'Fast' },
        ]
    ) {
        return [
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
        ]
    }

    private static get flowMenu() {
        return screen.getByRole('button', { name: /^Flow template: / })
    }

    private static get openFlowList() {
        return screen.queryByRole('dialog', { name: 'Flow templates' })
    }

    private static get flowList() {
        if (!this.openFlowList) {
            fireEvent.click(this.flowMenu)
        }

        return this.openFlowList!
    }

    private static get subsection() {
        assert.isTrue(this.flowList !== null, 'Did not open the flow list!')

        return screen.getByRole('group', { name: 'Touch' })
    }

    private static get flowButtons() {
        return within(this.flowList)
            .queryAllByRole('button')
            .filter((button) => button.hasAttribute('aria-pressed'))
    }

    private static get flowNames() {
        return this.flowButtons.map(({ textContent }) => textContent)
    }

    private static get shownFlowNames() {
        return this.flowButtons
            .filter((button) => button.getAttribute('aria-pressed') === 'true')
            .map(({ textContent }) => textContent)
    }

    private static get addAndRemoveNames() {
        return within(this.flowList)
            .queryAllByRole('button', { name: /^(Add|Remove) / })
            .map((button) => button.getAttribute('aria-label'))
    }

    private static chooseFlow(name: string) {
        fireEvent.click(within(this.flowList).getByRole('button', { name }))
    }

    private static onlyStream(stream: 'Slow' | 'Fast') {
        const { nodes, edges } = this.splitFlow
        const other = stream === 'Slow' ? 'fast' : 'slow'

        return {
            nodes: nodes.filter(({ id }) => id !== other),
            edges: edges.filter((edge) => edge.stream === stream),
        }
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
    protected static async listsTemplatesOfTheSameSectionTogether() {
        this.renderSections()

        assert.isEqualDeep(
            within(this.flowList)
                .getAllByRole('group')
                .map((group) => [
                    group.firstElementChild?.textContent,
                    ...within(group)
                        .getAllByRole('button')
                        .map(({ textContent }) => textContent),
                ]),
            [['Senses', 'Tilt', 'Cold']],
            'Did not list templates of the same section together!'
        )
    }

    @test()
    protected static async listsASectionWhereItsFirstTemplateWas() {
        this.renderSections()

        assert.isEqualDeep(
            this.flowNames,
            ['Tilt', 'Cold', 'Demo pathway'],
            'Did not list a section where its first template was!'
        )
    }

    @test()
    protected static async usesOnlyTheChosenTemplateOfASection() {
        this.renderSections()

        this.chooseFlow('Cold')

        assert.isEqualDeep(
            this.latestModel.flow,
            this.coldFlow,
            'Did not use only the chosen template of a section!'
        )
    }

    @test()
    protected static async combinesFlowsOfDifferentSections() {
        this.renderWithSplitTemplate()

        this.chooseFlow('Fast touch')
        this.chooseFlow('Add Demo pathway')

        assert.isEqualDeep(
            [this.latestModel.flow.edges, this.shownFlowNames],
            [
                [...this.flow.edges, ...this.onlyStream('Fast').edges],
                ['Demo pathway', 'Fast touch'],
            ],
            'Did not combine flows of different sections!'
        )
    }

    @test()
    protected static async keepsEachCombinedFlowApart() {
        this.renderWithSplitTemplate()

        this.chooseFlow('Fast touch')
        this.chooseFlow('Add Demo pathway')

        assert.isEqualDeep(
            this.latestModel.flow.parts,
            [this.flow, this.onlyStream('Fast')],
            'Did not keep each combined flow apart!'
        )
    }

    @test()
    protected static async ordersAndGroupsCombinedStructuresByLevel() {
        const leveled = (structures: [string, string, string?][]) => ({
            nodes: structures.map(([id, group, level]) => ({
                id,
                label: id,
                abbreviation: id,
                group,
                ...(level ? { level } : {}),
            })),
            edges: [],
        })
        this.renderSections(
            leveled([
                ['m1', 'H1', 'Cerebral cortex'],
                ['sp5c', 'Inputs', 'Spinal & brainstem relays'],
                ['toes', 'Outputs', 'Muscles'],
            ])
        )

        this.chooseFlow('Cold')
        this.chooseFlow('Add Demo pathway')

        assert.isEqualDeep(
            this.latestModel.flow.nodes.map(({ id, group }) => [id, group]),
            [
                ['toes', 'Muscles'],
                ['sp5c', 'Spinal & brainstem relays'],
                ['m1', 'Cerebral cortex'],
                ['skin', undefined],
                ['cord', undefined],
            ],
            'Did not order and group combined structures by level!'
        )
    }

    @test()
    protected static async placesCerebralCortexAboveTheBasalGanglia() {
        const flow = this.chainOf([
            ['ofc', 'A'],
            ['putamen', 'B'],
        ])
        const levels = ['Cerebral cortex', 'Basal ganglia & amygdala']
        this.renderSections({
            ...flow,
            nodes: flow.nodes.map((node, index) => ({
                ...node,
                level: levels[index],
            })),
        })

        this.chooseFlow('Cold')
        this.chooseFlow('Add Demo pathway')

        assert.isEqualDeep(
            this.latestModel.flow.nodes.slice(0, 2).map(({ id }) => id),
            ['putamen', 'ofc'],
            'Did not place cerebral cortex above the basal ganglia!'
        )
    }

    @test()
    protected static async keepsTheGroupsOfALoneFlow() {
        const flow = this.chainOf([['nose', 'Nose']])
        this.renderSections({
            ...flow,
            nodes: flow.nodes.map((node) => ({ ...node, level: 'Muscles' })),
        })

        this.chooseFlow('Cold')

        assert.isEqualDeep(
            this.latestModel.flow.nodes.map(({ group }) => group),
            ['Nose'],
            'Did not keep the groups of a lone flow!'
        )
    }

    @test()
    protected static async drawsAStructureOnceWhenItsGroupsDiffer() {
        this.renderSections(this.chainOf([['idd', 'Integration']]))

        this.chooseFlow('Cold')
        this.chooseFlow('Add Tilt')

        assert.isEqual(
            this.latestModel.flow.nodes.filter(({ id }) => id === 'idd').length,
            1,
            'Did not draw a structure once when its groups differ!'
        )
    }

    @test()
    protected static async readsSeveralStreamsOfAConnection() {
        const flow = this.flow
        const streamed = {
            ...flow,
            edges: flow.edges.map((edge) => ({ ...edge, stream: ['A', 'B'] })),
        }
        this.receiveFlow(streamed)

        assert.isEqualDeep(
            this.latestModel.flow,
            streamed,
            'Did not read several streams of a connection!'
        )
    }

    @test()
    protected static async skipsSeveralStreamsItCannotRead() {
        const flow = this.flow
        this.receiveFlow({
            ...flow,
            edges: flow.edges.map((edge) => ({ ...edge, stream: ['A', 4] })),
        })

        assert.isEqualDeep(
            this.latestModel.flow,
            flow,
            'Did not skip several streams it could not read!'
        )
    }

    @test()
    protected static async showsConnectionsOfSeveralStreamsInEachOfTheirFlows() {
        const flow = this.splitFlow
        const shared = {
            ...flow.edges[0],
            id: 'shared',
            stream: ['Slow', 'Fast'],
        }
        this.render()
        this.receiveTemplates([
            {
                fileName: 'touch.json',
                template: {
                    schemaVersion: 1,
                    name: 'Touch',
                    flow: { ...flow, edges: [...flow.edges, shared] },
                    flows: [{ name: 'Fast touch', stream: 'Fast' }],
                },
            },
        ])

        this.chooseFlow('Fast touch')

        assert.isEqualDeep(
            this.latestModel.flow.edges.map(({ id }) => id),
            ['fast-ganglion', 'shared'],
            'Did not show connections of several streams in their flows!'
        )
    }

    @test()
    protected static async combinesStructuresOfASectionByGroup() {
        this.combineSection()

        assert.isEqualDeep(
            this.latestModel.flow.nodes.map(({ id, group }) => [id, group]),
            [
                ['ear', 'Labyrinth'],
                ['nose', 'Nose'],
                ['scarpa', 'Ganglia'],
                ['tg', 'Ganglia'],
                ['relay', 'Relays'],
                ['pivc', 'Cortex'],
                ['idd', 'Cortex'],
            ],
            'Did not combine structures of a section by group!'
        )
    }

    @test()
    protected static async combinesConnectionsOfASection() {
        this.combineSection()

        assert.isEqualDeep(
            this.latestModel.flow.edges,
            [...this.tiltFlow.edges, ...this.coldFlow.edges],
            'Did not combine connections of a section!'
        )
    }

    @test()
    protected static async drawsStructuresAndConnectionsSharedInASectionOnce() {
        this.renderSections(this.tiltFlow)

        this.chooseFlow('Cold')
        this.chooseFlow('Add Tilt')

        assert.isEqualDeep(
            [this.latestModel.flow.nodes, this.latestModel.flow.edges],
            [this.tiltFlow.nodes, this.tiltFlow.edges],
            'Did not draw what is shared in a section once!'
        )
    }

    @test()
    protected static async ignoresASectionItCannotRead() {
        this.renderSections(this.coldFlow, 7)

        assert.isEqual(
            within(this.flowList).queryAllByRole('group').length,
            0,
            'Did not ignore a section it could not read!'
        )
    }

    @test()
    protected static async combinesStructuresBelowTheSharedOneTheyLeadTo() {
        this.renderSections(
            this.chainOf([
                ['nose', 'Nose'],
                ['idfa', 'Cortex'],
                ['idd', 'Cortex'],
            ])
        )

        this.chooseFlow('Cold')
        this.chooseFlow('Add Tilt')

        assert.isEqualDeep(
            this.latestModel.flow.nodes
                .filter(({ group }) => group === 'Cortex')
                .map(({ id }) => id),
            ['pivc', 'idfa', 'idd'],
            'Did not combine structures below the shared one they lead to!'
        )
    }

    private static combineSection() {
        this.renderSections()
        this.chooseFlow('Cold')
        this.chooseFlow('Add Tilt')
    }

    private static renderSections(
        coldFlow: unknown = this.coldFlow,
        section: unknown = 'Senses'
    ) {
        const file = (name: string, flow: unknown) => ({
            fileName: `${name}.json`,
            template: { schemaVersion: 1, name, section, flow },
        })

        this.render()
        this.receiveTemplates([
            file('Tilt', this.tiltFlow),
            this.templateFiles[0],
            file('Cold', coldFlow),
        ])
    }

    private static get tiltFlow() {
        return this.chainOf([
            ['ear', 'Labyrinth'],
            ['scarpa', 'Ganglia'],
            ['pivc', 'Cortex'],
            ['idd', 'Cortex'],
        ])
    }

    private static get coldFlow() {
        return this.chainOf([
            ['nose', 'Nose'],
            ['tg', 'Ganglia'],
            ['relay', 'Relays'],
            ['idd', 'Cortex'],
        ])
    }

    private static chainOf(structures: [string, string][]) {
        return {
            nodes: structures.map(([id, group]) => ({
                id,
                label: id,
                abbreviation: id,
                group,
            })),
            edges: structures.slice(1).map(([target], index) => ({
                id: `${structures[index][0]}-${target}`,
                source: structures[index][0],
                target,
                side: 'ipsilateral' as const,
            })),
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

        this.chooseFlow('Odd')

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
        this.chooseFlow('Grouped')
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

        this.chooseFlow('Sided')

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

        this.chooseFlow('Odd')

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

        this.chooseFlow('Odd')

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
        this.chooseFlow('Demo pathway')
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

    private static get orchestratorSocket() {
        return FakeWebSocket.instances.at(-1)!
    }

    private static openGraphSettings() {
        fireEvent.click(screen.getByRole('button', { name: 'Graph settings' }))
    }

    private static render(initialModel = emptyModel) {
        const Harness: React.FC = () => {
            const [model, setModel] = useState<Model>(initialModel)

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
}
