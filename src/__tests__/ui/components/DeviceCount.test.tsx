import { test, assert } from '@neurodevs/node-tdd'
import { fireEvent, render, screen } from '@testing-library/react'

import DeviceCount from '../../../ui/components/DeviceCount'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class DeviceCountTest extends AbstractPackageTest {
    private static readonly threeDevices = [
        'Muse',
        'Zephyr BioHarness 3',
        'Zephyr BioHarness 3',
    ]

    @test()
    protected static async countsDevices() {
        const texts = [this.threeDevices, ['Muse 2'], []].map(
            (deviceNames) =>
                render(<DeviceCount deviceNames={deviceNames} />).container
                    .textContent
        )

        assert.isEqualDeep(
            texts,
            ['3 devices', '1 device', ''],
            'Did not count devices!'
        )
    }

    @test()
    protected static async listsFullNamesOnePerRowWhileHovered() {
        const button = this.render()

        fireEvent.mouseEnter(button)
        const hovered = this.listed
        fireEvent.mouseLeave(button)

        assert.isEqualDeep(
            { hovered, afterwards: this.listed },
            {
                hovered: [
                    'Muse (model not recorded)',
                    'Zephyr BioHarness 3.0',
                    'Zephyr BioHarness 3.0',
                ],
                afterwards: [],
            },
            'Did not list full names while hovered!'
        )
    }

    @test()
    protected static async listsNamesWhileFocusedUntilEscape() {
        const button = this.render()

        fireEvent.focus(button)
        const isDescribed =
            button.getAttribute('aria-describedby') ===
            screen.queryByRole('tooltip')?.id
        fireEvent.keyDown(button, { key: 'Escape' })

        assert.isEqualDeep(
            { isDescribed, afterwards: this.listed },
            { isDescribed: true, afterwards: [] },
            'Did not list names while focused until Escape!'
        )
    }

    @test()
    protected static async hidesNamesOnScroll() {
        fireEvent.mouseEnter(this.render())
        fireEvent.scroll(window)

        assert.isEqualDeep(this.listed, [], 'Did not hide names on scroll!')
    }

    private static render() {
        render(<DeviceCount deviceNames={this.threeDevices} />)
        return screen.getByRole('button', { name: '3 devices' })
    }

    private static get listed() {
        return screen
            .queryAllByRole('listitem')
            .map(({ textContent }) => textContent)
    }
}
