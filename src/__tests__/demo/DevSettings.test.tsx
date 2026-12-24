import { test, assert } from '@neurodevs/node-tdd'
import { fireEvent, render, screen } from '@testing-library/react'

import DevSettings from '../../demo/DevSettings'
import AbstractPackageTest from '../AbstractPackageTest'

export default class DevSettingsTest extends AbstractPackageTest {
    private static generatedMinutes: number[]
    private static maxMinutes: number

    protected static async beforeEach() {
        await super.beforeEach()

        this.generatedMinutes = []
        this.maxMinutes = 60

        render(
            <DevSettings
                maxMinutes={() => this.maxMinutes}
                onGenerateMinutes={(minutes) =>
                    this.generatedMinutes.push(minutes)
                }
            />
        )
    }

    @test()
    protected static async keepsSettingsClosedAtFirst() {
        assert.isEqualDeep(
            {
                isExpanded: this.gearButton.getAttribute('aria-expanded'),
                numInputs: screen.queryAllByRole('spinbutton').length,
            },
            { isExpanded: 'false', numInputs: 0 },
            'Did not keep settings closed at first!'
        )
    }

    @test()
    protected static async opensSettingsWhenGearIsClicked() {
        fireEvent.click(this.gearButton)

        assert.isTruthy(
            screen.queryByRole('spinbutton', { name: 'Minutes of data' }),
            'Did not open settings when gear was clicked!'
        )
    }

    @test()
    protected static async closesSettingsWhenGearIsClickedAgain() {
        fireEvent.click(this.gearButton)
        fireEvent.click(this.gearButton)

        assert.isNull(
            screen.queryByRole('spinbutton', { name: 'Minutes of data' }),
            'Did not close settings when gear was clicked again!'
        )
    }

    @test()
    protected static async generatesFifteenMinutesByDefault() {
        fireEvent.click(this.gearButton)
        fireEvent.click(screen.getByRole('button', { name: 'Generate' }))

        assert.isEqualDeep(
            this.generatedMinutes,
            [15],
            'Did not generate fifteen minutes by default!'
        )
    }

    @test()
    protected static async generatesTheChosenMinutesOfData() {
        fireEvent.click(this.gearButton)
        fireEvent.change(
            screen.getByRole('spinbutton', { name: 'Minutes of data' }),
            { target: { value: '5' } }
        )
        fireEvent.click(screen.getByRole('button', { name: 'Generate' }))

        assert.isEqualDeep(
            this.generatedMinutes,
            [5],
            'Did not generate the chosen minutes of data!'
        )
    }

    @test()
    protected static async generatesNothingWithoutPositiveMinutes() {
        fireEvent.click(this.gearButton)
        fireEvent.change(
            screen.getByRole('spinbutton', { name: 'Minutes of data' }),
            { target: { value: '0' } }
        )

        assert.isTrue(
            (
                screen.getByRole('button', {
                    name: 'Generate',
                }) as HTMLButtonElement
            ).disabled,
            'Offered to generate without positive minutes!'
        )
    }

    @test()
    protected static async showsHowManyMinutesItCanGenerate() {
        this.maxMinutes = 26
        fireEvent.click(this.gearButton)

        assert.isTruthy(
            screen.queryByText('Up to 26 min with these biosensors'),
            'Did not show how many minutes it can generate!'
        )
    }

    @test()
    protected static async generatesNothingBeyondWhatTheTabCanHold() {
        this.maxMinutes = 10
        fireEvent.click(this.gearButton)

        assert.isTrue(
            this.generateButton.disabled,
            'Offered to generate beyond what the tab can hold!'
        )
    }

    @test()
    protected static async asksToStartStreamingWhenItCanGenerateNothing() {
        this.maxMinutes = 0
        fireEvent.click(this.gearButton)

        assert.isEqualDeep(
            {
                hint: screen.queryByText('Start streaming to generate data')
                    ?.tagName,
                isDisabled: this.generateButton.disabled,
            },
            { hint: 'SPAN', isDisabled: true },
            'Did not ask to start streaming when it can generate nothing!'
        )
    }

    @test()
    protected static async closesSettingsOnceGenerating() {
        fireEvent.click(this.gearButton)
        fireEvent.click(this.generateButton)

        assert.isNull(
            screen.queryByRole('spinbutton', { name: 'Minutes of data' }),
            'Did not close settings once generating!'
        )
    }

    private static get generateButton() {
        return screen.getByRole('button', {
            name: 'Generate',
        }) as HTMLButtonElement
    }

    private static get gearButton() {
        return screen.getByRole('button', { name: 'Dev settings' })
    }
}
