import { test, assert } from '@neurodevs/node-tdd'

import watchWhetherOutOfSight, {
    WatchedPage,
} from '../../demo/watchWhetherOutOfSight'
import FakeIntersectionObserver from '../../testDoubles/IntersectionObserver/FakeIntersectionObserver'
import AbstractPackageTest from '../AbstractPackageTest'

export default class WatchWhetherOutOfSightTest extends AbstractPackageTest {
    private static page: WatchedPage & { document: { visibilityState: string } }
    private static reports: boolean[]

    protected static async beforeEach() {
        await super.beforeEach()
        FakeIntersectionObserver.resetTestDouble()

        this.page = {
            root: {} as Element,
            document: Object.assign(new EventTarget(), {
                visibilityState: 'visible',
            }),
            IntersectionObserver:
                FakeIntersectionObserver as unknown as typeof IntersectionObserver,
        }
        this.reports = []

        watchWhetherOutOfSight(
            (isOutOfSight) => this.reports.push(isOutOfSight),
            this.page
        )
    }

    @test()
    protected static async watchesTheWholePage() {
        assert.isEqualDeep(
            FakeIntersectionObserver.latest.observed,
            [this.page.root],
            'Did not watch the whole page!'
        )
    }

    @test()
    protected static async reportsOutOfSightOnceScrolledOffScreen() {
        this.scroll({ isOnScreen: false })

        assert.isEqualDeep(
            this.reports,
            [true],
            'Did not report out of sight once scrolled off screen!'
        )
    }

    @test()
    protected static async reportsInSightOnceBackOnScreen() {
        this.scroll({ isOnScreen: false })
        this.scroll({ isOnScreen: true })

        assert.isEqualDeep(
            this.reports,
            [true, false],
            'Did not report in sight once back on screen!'
        )
    }

    @test()
    protected static async reportsOutOfSightWhileItsTabIsHidden() {
        this.scroll({ isOnScreen: true })
        this.setTabVisibility('hidden')

        assert.isEqualDeep(
            this.reports,
            [false, true],
            'Did not report out of sight while its tab was hidden!'
        )
    }

    @test()
    protected static async staysOutOfSightUntilBothOnScreenAndShown() {
        this.setTabVisibility('hidden')
        this.scroll({ isOnScreen: false })
        this.setTabVisibility('visible')
        this.scroll({ isOnScreen: true })

        assert.isEqualDeep(
            this.reports,
            [true, true, true, false],
            'Did not stay out of sight until both on screen and shown!'
        )
    }

    private static scroll({ isOnScreen }: { isOnScreen: boolean }) {
        FakeIntersectionObserver.latest.report([
            { target: this.page.root, isIntersecting: isOnScreen },
        ])
    }

    private static setTabVisibility(visibilityState: string) {
        this.page.document.visibilityState = visibilityState
        this.page.document.dispatchEvent(new Event('visibilitychange'))
    }
}
