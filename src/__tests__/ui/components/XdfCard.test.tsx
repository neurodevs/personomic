import { test, assert } from '@neurodevs/node-tdd'
import { fireEvent, render, screen } from '@testing-library/react'

import XdfCard from '../../../ui/components/XdfCard'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class XdfCardTest extends AbstractPackageTest {
    protected static async beforeEach() {
        await super.beforeEach()
        render(<XdfCard title="Raw XDF">contents</XdfCard>)
    }

    @test()
    protected static async hidesContentsByDefault() {
        assert.isEqualDeep(
            this.shown,
            { isExpanded: 'false', title: 'Expand', hasContents: false },
            'Did not hide contents by default!'
        )
    }

    @test()
    protected static async showsContentsWhenHeaderIsClicked() {
        fireEvent.click(this.header)

        assert.isEqualDeep(
            this.shown,
            { isExpanded: 'true', title: 'Collapse', hasContents: true },
            'Did not show contents when header is clicked!'
        )
    }

    @test()
    protected static async hidesContentsWhenHeaderIsClickedAgain() {
        fireEvent.click(this.header)
        fireEvent.click(this.header)

        assert.isFalse(
            this.shown.hasContents,
            'Did not hide contents when header is clicked again!'
        )
    }

    @test()
    protected static async staysOpenWhenContentsAreClicked() {
        fireEvent.click(this.header)
        fireEvent.click(screen.getByText('contents'))

        assert.isTrue(
            this.shown.hasContents,
            'Did not stay open when contents are clicked!'
        )
    }

    private static get header() {
        return screen.getByRole('button', { name: 'Raw XDF' })
    }

    private static get shown() {
        return {
            isExpanded: this.header.getAttribute('aria-expanded'),
            title: this.header.title,
            hasContents: screen.queryByText('contents') !== null,
        }
    }
}
