import { test, assert } from '@neurodevs/node-tdd'

import reloadWhenLeftIdle from '../../demo/reloadWhenLeftIdle'
import AbstractPackageTest from '../AbstractPackageTest'

export default class ReloadWhenLeftIdleTest extends AbstractPackageTest {
    private static numReloads: number
    private static activity: EventTarget
    private static stop?: () => void

    protected static async beforeEach() {
        await super.beforeEach()
        this.numReloads = 0
        this.activity = new EventTarget()
    }

    protected static async afterEach() {
        this.stop?.()
        await super.afterEach()
    }

    @test()
    protected static async reloadsOnceLeftIdle() {
        this.startWatching()

        await this.wait(45)

        assert.isEqual(this.numReloads, 1, 'Did not reload once left idle!')
    }

    @test('pointer moves', 'pointermove')
    @test('pointer presses', 'pointerdown')
    @test('key presses', 'keydown')
    @test('wheel scrolls', 'wheel')
    @test('touches', 'touchstart')
    protected static async staysWhileSomeoneIsUsingIt(eventName: string) {
        this.startWatching()

        for (let i = 0; i < 6; i++) {
            await this.wait(10)
            this.activity.dispatchEvent(new Event(eventName))
        }

        assert.isEqual(
            this.numReloads,
            0,
            `Did not stay while someone was using it (${eventName})!`
        )
    }

    @test()
    protected static async stopsWatchingWhenStopped() {
        this.startWatching()
        this.stop!()

        await this.wait(45)

        assert.isEqual(
            this.numReloads,
            0,
            'Did not stop watching when stopped!'
        )
    }

    private static startWatching() {
        this.stop = reloadWhenLeftIdle(20, {
            activity: this.activity,
            reload: () => {
                this.numReloads++
            },
        })
    }
}
