import { test, assert } from '@neurodevs/node-tdd'
import { fireEvent, render, screen } from '@testing-library/react'

import CollapseToggle from '../../../ui/components/CollapseToggle'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class CollapseToggleTest extends AbstractPackageTest {
    @test('says it collapses when expanded', true, 'Collapse')
    @test('says it expands when collapsed', false, 'Expand')
    protected static async saysWhatPressingItDoes(
        isExpanded: boolean,
        title: string
    ) {
        this.renderToggle(isExpanded)

        assert.isEqualDeep(
            {
                title: this.toggle.title,
                isExpanded: this.toggle.getAttribute('aria-expanded'),
            },
            { title, isExpanded: String(isExpanded) },
            'Did not say what pressing it does!'
        )
    }

    @test()
    protected static async callsOnToggleWhenPressed() {
        let numToggles = 0
        this.renderToggle(true, () => numToggles++)

        fireEvent.click(this.toggle)

        assert.isEqual(numToggles, 1, 'Did not call onToggle when pressed!')
    }

    private static renderToggle(isExpanded: boolean, onToggle = () => {}) {
        render(
            <CollapseToggle
                label="EEG plots"
                isExpanded={isExpanded}
                onToggle={onToggle}
            />
        )
    }

    private static get toggle() {
        return screen.getByRole('button', { name: 'EEG plots' })
    }
}
