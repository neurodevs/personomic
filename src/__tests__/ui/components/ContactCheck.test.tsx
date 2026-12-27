import { test, assert } from '@neurodevs/node-tdd'
import { render, screen } from '@testing-library/react'

import ContactCheck, {
    ContactLevel,
    contactReadingsOf,
} from '../../../ui/components/ContactCheck'
import AbstractPackageTest from '../../AbstractPackageTest'

export default class ContactCheckTest extends AbstractPackageTest {
    private static readonly sampleRateHz = 256
    private static readonly channelNames = ['TP10', 'AF8', 'TP9', 'AF7', 'AUX']

    @test('worn sensor is good', 25, 'good')
    @test('noisy sensor is fair', 100, 'fair')
    @test('sensor off the skin is poor', 600, 'poor')
    @test('flat sensor is poor', 0, 'poor')
    protected static async ratesContactByHowMuchTheSignalVaries(
        microvolts: number,
        level: ContactLevel
    ) {
        assert.isEqualDeep(
            this.levelsOf(() => microvolts),
            [level, level, level, level],
            'Did not rate contact by how much the signal varies!'
        )
    }

    @test('60 Hz', 60)
    @test('50 Hz', 50)
    protected static async ignoresMainsHum(humHz: number) {
        assert.isEqualDeep(
            this.levelsOf(() => 15, { humHz, humMicrovolts: 250 }),
            ['good', 'good', 'good', 'good'],
            'Did not ignore mains hum!'
        )
    }

    @test()
    protected static async ratesSignalPinnedAtItsLimitsAsPoor() {
        assert.isEqualDeep(
            this.levelsOf(() => 15, {
                humHz: 60,
                humMicrovolts: 2000,
                limitMicrovolts: 1000,
            }),
            ['poor', 'poor', 'poor', 'poor'],
            'Did not rate signal pinned at its limits as poor!'
        )
    }

    @test()
    protected static async measuresToTheNearestTenMicrovolts() {
        assert.isEqualDeep(
            this.microvoltsOf(() => 26),
            [30, 30, 30, 30],
            'Did not measure to the nearest 10 microvolts!'
        )
    }

    @test()
    protected static async ratesByTheRoundedMicrovolts() {
        assert.isEqualDeep(
            this.levelsOf(() => 44),
            ['good', 'good', 'good', 'good'],
            'Did not rate by the rounded microvolts!'
        )
    }

    @test()
    protected static async averagesOutChangesFromSecondToSecond() {
        assert.isEqualDeep(
            this.microvoltsOf((second) => [100, 140][second % 2], {
                seconds: 8,
            }),
            [120, 120, 120, 120],
            'Did not average out changes from second to second!'
        )
    }

    @test()
    protected static async holdsReadingUntilTheNextWholeSecond() {
        assert.isEqualDeep(
            this.microvoltsOf((second) => (second < 8 ? 30 : 600), {
                seconds: 8.9,
            }),
            [30, 30, 30, 30],
            'Did not hold reading until the next whole second!'
        )
    }

    @test()
    protected static async doesNotShowQuietSignalAsZero() {
        render(<ContactCheck readings={this.readingsOf(() => 3)} />)

        assert.isLength(
            screen.queryAllByText('<10 µV'),
            4,
            'Should not have shown a quiet signal as zero!'
        )
    }

    @test()
    protected static async ratesEachSensorOnItsOwn() {
        const readings = this.readingsOf((_, channel) =>
            this.channelNames[channel] === 'TP9' ? 600 : 25
        )

        assert.isEqualDeep(
            readings.map(({ channel, level }) => [channel, level]),
            [
                ['TP9', 'poor'],
                ['AF7', 'good'],
                ['AF8', 'good'],
                ['TP10', 'good'],
            ],
            'Did not rate each sensor on its own!'
        )
    }

    @test()
    protected static async ignoresOneSecondOfBlinking() {
        assert.isEqualDeep(
            this.levelsOf((second) => (second === 2 ? 300 : 25)),
            ['good', 'good', 'good', 'good'],
            'Did not ignore one second of blinking!'
        )
    }

    @test()
    protected static async ignoresSlowDrift() {
        assert.isEqualDeep(
            this.levelsOf(() => 25, { driftPerSecond: 60 }),
            ['good', 'good', 'good', 'good'],
            'Did not ignore slow drift!'
        )
    }

    @test()
    protected static async forgetsPoorContactOnceItImproves() {
        assert.isEqualDeep(
            this.levelsOf((second) => (second < 6 ? 600 : 25), { seconds: 12 }),
            ['good', 'good', 'good', 'good'],
            'Did not forget poor contact once it improved!'
        )
    }

    @test('until three seconds arrived', { seconds: 2 }, 'measuring')
    @test('once data stops arriving', { isArriving: false }, 'waiting')
    protected static async doesNotRate(
        options: SignalOptions,
        level: ContactLevel
    ) {
        assert.isEqualDeep(
            this.levelsOf(() => 25, options),
            [level, level, level, level],
            'Should not have rated contact!'
        )
    }

    @test()
    protected static async doesNotRateWithoutData() {
        assert.isEqualDeep(
            contactReadingsOf({
                deviceName: 'Muse 2',
                channelNames: this.channelNames,
                sampleRateHz: this.sampleRateHz,
                isArriving: false,
            }).map(({ level }) => level),
            ['waiting', 'waiting', 'waiting', 'waiting'],
            'Should not have rated contact without data!'
        )
    }

    @test()
    protected static async saysWhenNoDataArrives() {
        render(
            <ContactCheck
                readings={this.readingsOf(() => 25, { isArriving: false })}
            />
        )

        assert.isLength(
            screen.queryAllByText('No data'),
            4,
            'Did not say that no data arrives!'
        )
    }

    @test()
    protected static async checksOnlyMuseHeadbands() {
        assert.isLength(
            contactReadingsOf({
                deviceName: 'OpenBCI Cyton',
                channelNames: this.channelNames,
                sampleRateHz: this.sampleRateHz,
                isArriving: true,
            }),
            0,
            'Should have checked only Muse headbands!'
        )
    }

    @test()
    protected static async saysHowEachSensorIsDoingAndHowToFixIt() {
        render(
            <ContactCheck
                readings={this.readingsOf((_, channel) =>
                    this.channelNames[channel] === 'TP9' ? 600 : 25
                )}
            />
        )

        assert.isEqualDeep(
            screen.getAllByRole('listitem').map((item) => item.textContent),
            [
                'TP9Behind left ear600 µVPoorDampen the sensor and press it to bare skin',
                'AF7Left forehead30 µVGood',
                'AF8Right forehead30 µVGood',
                'TP10Behind right ear30 µVGood',
            ],
            'Did not say how each sensor is doing and how to fix it!'
        )
    }

    @test()
    protected static async lightsEachSensorOnTheHead() {
        const { container } = render(
            <ContactCheck
                readings={this.readingsOf((_, channel) =>
                    this.channelNames[channel] === 'TP9' ? 600 : 25
                )}
            />
        )

        assert.isEqualDeep(
            Array.from(container.querySelectorAll('svg [data-channel]')).map(
                (light) => [
                    light.getAttribute('data-channel'),
                    light.getAttribute('data-level'),
                ]
            ),
            [
                ['TP9', 'poor'],
                ['AF7', 'good'],
                ['AF8', 'good'],
                ['TP10', 'good'],
            ],
            'Did not light each sensor on the head!'
        )
    }

    private static microvoltsOf(
        microvoltsAt: MicrovoltsAt,
        options?: SignalOptions
    ) {
        return this.readingsOf(microvoltsAt, options).map(
            ({ microvolts }) => microvolts
        )
    }

    private static levelsOf(
        microvoltsAt: MicrovoltsAt,
        options?: SignalOptions
    ) {
        return this.readingsOf(microvoltsAt, options).map(({ level }) => level)
    }

    private static readingsOf(
        microvoltsAt: MicrovoltsAt,
        options: SignalOptions = {}
    ) {
        const {
            seconds = 5,
            driftPerSecond = 0,
            humHz = 60,
            humMicrovolts = 0,
            limitMicrovolts = Infinity,
            isArriving = true,
        } = options
        const samples: number[] = []
        const timestamps: number[] = []

        for (let i = 0; i < seconds * this.sampleRateHz; i++) {
            const t = i / this.sampleRateHz
            const wave = Math.SQRT2 * Math.sin(2 * Math.PI * 10 * t)

            const hum = Math.SQRT2 * Math.sin(2 * Math.PI * humHz * t)

            timestamps.push(t)
            this.channelNames.forEach((_, channel) => {
                const microvolts =
                    driftPerSecond * t +
                    humMicrovolts * hum +
                    wave * microvoltsAt(Math.floor(t), channel)

                samples.push(
                    Math.max(
                        -limitMicrovolts,
                        Math.min(limitMicrovolts, microvolts)
                    )
                )
            })
        }

        return contactReadingsOf({
            deviceName: 'Muse 2',
            channelNames: this.channelNames,
            sampleRateHz: this.sampleRateHz,
            samples,
            timestamps,
            isArriving,
        })
    }
}

type MicrovoltsAt = (second: number, channel: number) => number

interface SignalOptions {
    seconds?: number
    driftPerSecond?: number
    humHz?: number
    humMicrovolts?: number
    limitMicrovolts?: number
    isArriving?: boolean
}
