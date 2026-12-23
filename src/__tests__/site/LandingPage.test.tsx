import { test, assert } from '@neurodevs/node-tdd'
import { render, screen, within } from '@testing-library/react'

import { DEVICE_NAMES } from '@neurodevs/node-biosensors/build/types.js'
import displayNameOf from '../../functions/displayNameOf'
import LandingPage, { productionDemoUrl } from '../../site/LandingPage'
import AbstractPackageTest from '../AbstractPackageTest'

export default class LandingPageTest extends AbstractPackageTest {
    @test()
    protected static async opensTheDemoOnItsOwnSubdomain() {
        assert.isEqual(
            productionDemoUrl,
            'https://demo.personomic.app/',
            'Did not open the demo on its own subdomain!'
        )
    }

    @test()
    protected static async pointsEveryDemoButtonToTheDemo() {
        render(<LandingPage />)

        const demoLinks = screen.getAllByRole('link', { name: /demo/i })

        assert.isEqualDeep(
            demoLinks.map((link) => link.getAttribute('href')),
            demoLinks.map(() => productionDemoUrl),
            'Did not point every demo button to the demo!'
        )
    }

    @test()
    protected static async pointsEveryDemoButtonToTheDemoItIsGiven() {
        render(<LandingPage demoUrl="/demo.html" />)

        const demoLinks = screen.getAllByRole('link', { name: /demo/i })

        assert.isEqualDeep(
            demoLinks.map((link) => link.getAttribute('href')),
            demoLinks.map(() => '/demo.html'),
            'Did not point every demo button to the demo it was given!'
        )
    }

    @test()
    protected static async offersTheDemoAtTheTopOfThePage() {
        render(<LandingPage />)

        const hero = screen.getByRole('region', { name: /Biosignal/ })

        assert.isEqual(
            within(hero).getAllByRole('link', { name: /demo/i }).length,
            1,
            'Did not offer the demo at the top of the page!'
        )
    }

    @test()
    protected static async embedsTheDemoRecordingAMuseSAthena() {
        render(<LandingPage />)

        assert.isEqual(
            this.embeddedDemo.getAttribute('src'),
            `${productionDemoUrl}?autostart`,
            'Did not embed the demo recording a Muse S Athena!'
        )
    }

    @test()
    protected static async embedsTheDemoItIsGiven() {
        render(<LandingPage demoUrl="/demo.html" />)

        assert.isEqual(
            this.embeddedDemo.getAttribute('src'),
            '/demo.html?autostart',
            'Did not embed the demo it was given!'
        )
    }

    @test()
    protected static async embedsTheDemoRightBelowTheHero() {
        render(<LandingPage />)

        const hero = screen.getByRole('region', { name: /Biosignal/ })

        assert.isEqual(
            hero.nextElementSibling?.contains(this.embeddedDemo),
            true,
            'Did not embed the demo right below the hero!'
        )
    }

    @test()
    protected static async listsEverySupportedBiosensor() {
        render(<LandingPage />)

        const list = screen.getByRole('list', { name: 'Supported biosensors' })
        const missing = DEVICE_NAMES.map(displayNameOf).filter(
            (name) => within(list).queryAllByText(name).length === 0
        )

        assert.isEqualDeep(missing, [], 'Did not list every biosensor!')
    }

    @test()
    protected static async linksEachLibraryToItsRepository() {
        render(<LandingPage />)

        const list = screen.getByRole('list', { name: 'Open-source libraries' })
        const wrongLinks = within(list)
            .getAllByRole('link')
            .filter(
                (link) =>
                    link.getAttribute('href') !==
                    `https://github.com/neurodevs/${link.textContent}`
            )
            .map((link) => link.textContent)

        assert.isEqualDeep(
            wrongLinks,
            [],
            'Did not link each library to its repository!'
        )
    }

    private static get embeddedDemo() {
        return screen.getByTitle(/Personomic demo/)
    }
}
