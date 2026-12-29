import React from 'react'
import { test, assert } from '@neurodevs/node-tdd'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import AddBiosensorButton from '../../../ui/components/AddBiosensorButton'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class AddBiosensorButtonTest extends AbstractPackageTest {
    private static readonly names = [this.generateId(), this.generateId()]
    private static addedNames: string[] = []
    private static removedNames: string[] = []

    protected static async beforeEach() {
        await super.beforeEach()

        this.addedNames = []
        this.removedNames = []
        this.renderWith()
    }

    @test()
    protected static async rendersAddBiosensorButton() {
        assert.isTruthy(this.button, 'Did not render add biosensor button!')
    }

    @test()
    protected static async hidesBiosensorNamesUntilOpened() {
        assert.isLength(
            this.options,
            0,
            'Showed biosensor names before opening!'
        )
    }

    @test()
    protected static async showsEachBiosensorNameWhenOpened() {
        this.open()

        assert.isEqualDeep(
            this.options.map((option) => option.textContent),
            this.names,
            'Did not show each biosensor name when opened!'
        )
    }

    @test()
    protected static async addsChosenBiosensor() {
        this.open()
        fireEvent.click(screen.getByText(this.names[1]))

        assert.isEqualDeep(
            this.addedNames,
            [this.names[1]],
            'Did not add chosen biosensor!'
        )
    }

    @test()
    protected static async keepsMenuOpenAfterChoosing() {
        this.open()
        fireEvent.click(screen.getByText(this.names[0]))

        assert.isLength(
            this.options,
            this.names.length,
            'Closed the menu after choosing!'
        )
    }

    @test()
    protected static async addsAnotherWithThePlusButton() {
        this.open()
        fireEvent.click(this.plusButtonOf(this.names[1]))
        fireEvent.click(this.plusButtonOf(this.names[1]))

        assert.isEqualDeep(
            this.addedNames,
            [this.names[1], this.names[1]],
            'Did not add another with the plus button!'
        )
    }

    @test()
    protected static async removesOneWithTheMinusButton() {
        this.renderWith({ counts: { [this.names[0]]: 2 } })
        this.open()

        fireEvent.click(this.minusButtonOf(this.names[0]))

        assert.isEqualDeep(
            this.removedNames,
            [this.names[0]],
            'Did not remove one with the minus button!'
        )
    }

    @test()
    protected static async showsHowManyOfEachAreAdded() {
        this.renderWith({ counts: { [this.names[1]]: 3 } })
        this.open()

        assert.isEqualDeep(
            this.names.map((name) => this.countOf(name)),
            ['0', '3'],
            'Did not show how many of each are added!'
        )
    }

    @test()
    protected static async disablesMinusWhenNoneAreAdded() {
        this.renderWith({ counts: { [this.names[1]]: 1 } })
        this.open()

        assert.isEqualDeep(
            this.names.map((name) => this.minusButtonOf(name).disabled),
            [true, false],
            'Did not disable minus only when none are added!'
        )
    }

    @test()
    protected static async disablesAddingNamesThatCannotBeAddedAgain() {
        this.renderWith({
            addableNames: [this.names[0]],
            counts: { [this.names[1]]: 1 },
        })
        this.open()

        assert.isEqualDeep(
            this.names.map((name) => [
                this.plusButtonOf(name).disabled,
                this.optionOf(name).disabled,
            ]),
            [
                [false, false],
                [true, true],
            ],
            'Did not disable adding a name that cannot be added again!'
        )
    }

    @test()
    protected static async closesMenuOnEscape() {
        this.open()
        fireEvent.keyDown(document, { key: 'Escape' })

        assert.isLength(this.options, 0, 'Did not close the menu on Escape!')
    }

    @test()
    protected static async closesMenuOnClickOutside() {
        this.open()
        fireEvent.click(document.body)

        assert.isLength(
            this.options,
            0,
            'Did not close the menu on a click outside it!'
        )
    }

    @test()
    protected static async closesMenuWhenButtonIsClickedAgain() {
        this.open()
        this.open()

        assert.isLength(
            this.options,
            0,
            'Did not close the menu when its button was clicked again!'
        )
    }

    @test()
    protected static async separatesFamiliesWithLine() {
        this.openWithNames([
            'Cognionics Quick-20r',
            'Muse S Athena',
            'Muse 2',
            'OpenBCI Cyton',
        ])

        assert.isEqualDeep(
            this.menuRows,
            [
                'Cognionics Quick-20r',
                '---',
                'Muse S Athena',
                'Muse 2',
                '---',
                'OpenBCI Cyton',
            ],
            'Did not separate families with a line!'
        )
    }

    @test()
    protected static async keepsMuseHeadsetsTogetherWhenNotAdjacent() {
        this.openWithNames(['Muse 2', 'OpenBCI Cyton', 'Muse S Gen 2'])

        assert.isEqualDeep(
            this.menuRows,
            ['Muse 2', 'Muse S Gen 2', '---', 'OpenBCI Cyton'],
            'Did not keep Muse headsets together when not adjacent!'
        )
    }

    @test()
    protected static async keepsPolarStrapsTogether() {
        this.openWithNames([
            'OpenBCI Cyton',
            'Polar H10',
            'Polar H9',
            'Zephyr BioHarness 3',
        ])

        assert.isEqualDeep(
            this.menuRows,
            [
                'OpenBCI Cyton',
                '---',
                'Polar H10',
                'Polar H9',
                '---',
                'Zephyr BioHarness 3.0',
            ],
            'Did not keep Polar straps together!'
        )
    }

    @test()
    protected static async showsNoLineForSingleFamily() {
        this.openWithNames(['Muse 2', 'Muse S Gen 2'])

        assert.isEqualDeep(
            this.menuRows,
            ['Muse 2', 'Muse S Gen 2'],
            'Showed a line for a single family!'
        )
    }

    @test()
    protected static async showsDisplayNameButAddsDeviceName() {
        cleanup()
        render(
            <AddBiosensorButton
                names={['Zephyr BioHarness 3']}
                onAdd={(name) => this.addedNames.push(name)}
            />
        )
        this.open()

        const [option] = this.options
        const shown = option.textContent
        fireEvent.click(option)

        assert.isEqualDeep(
            { shown, added: this.addedNames },
            { shown: 'Zephyr BioHarness 3.0', added: ['Zephyr BioHarness 3'] },
            'Did not show display name but add device name!'
        )
    }

    private static openWithNames(names: string[]) {
        cleanup()
        render(<AddBiosensorButton names={names} onAdd={() => {}} />)
        this.open()
    }

    private static renderWith(
        props: Partial<React.ComponentProps<typeof AddBiosensorButton>> = {}
    ) {
        cleanup()
        render(
            <AddBiosensorButton
                names={this.names}
                onAdd={(name) => this.addedNames.push(name)}
                onRemove={(name) => this.removedNames.push(name)}
                {...props}
            />
        )
    }

    private static plusButtonOf(name: string) {
        return screen.getByRole<HTMLButtonElement>('button', {
            name: `Add another ${name}`,
        })
    }

    private static minusButtonOf(name: string) {
        return screen.getByRole<HTMLButtonElement>('button', {
            name: `Remove a ${name}`,
        })
    }

    private static optionOf(name: string) {
        return screen.getByRole<HTMLButtonElement>('menuitem', { name })
    }

    private static countOf(name: string) {
        return screen.getByLabelText(`Number of ${name}`).textContent
    }

    private static get menuRows() {
        return Array.from(screen.getByRole('menu').children, (row) =>
            row.getAttribute('role') === 'separator'
                ? '---'
                : row.querySelector('[role="menuitem"]')!.textContent
        )
    }

    private static open() {
        fireEvent.click(this.button)
    }

    private static get button() {
        return screen.getByRole('button', { name: /add biosensor/i })
    }

    private static get options() {
        return screen.queryAllByRole('menuitem')
    }
}
