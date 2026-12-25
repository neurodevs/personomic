import {
    TextDecoder as NodeTextDecoder,
    TextEncoder as NodeTextEncoder,
} from 'node:util'

import PpgPeakDetector from '@neurodevs/node-biosignal-processing/build/impl/PpgPeakDetector.js'
import AbstractModuleTest from '@neurodevs/node-tdd'

import { setSpeaker } from '../functions/cueSpeaker'
import FakeIntersectionObserver from '../testDoubles/IntersectionObserver/FakeIntersectionObserver'
import FakePpgDetector from '../testDoubles/PpgDetector/FakePpgDetector'
import FakeResizeObserver from '../testDoubles/ResizeObserver/FakeResizeObserver'
import FakeSpeaker from '../testDoubles/Speaker/FakeSpeaker'
import {
    setIntersectionObserverComponent,
    setPeakFinderFactory,
    setResizeObserverComponent,
} from '../ui/components/StreamPlot'
import { findPeaksInThisThread } from '../ui/peakFinding/peakFinders'

export default class AbstractPackageTest extends AbstractModuleTest {
    static {
        this.giveJsdomTheTextCodingBrowsersHave()
        this.giveJsdomTheBlobReadingBrowsersHave()
    }

    protected static async beforeEach() {
        await super.beforeEach()

        setResizeObserverComponent(FakeResizeObserver as any)
        FakeResizeObserver.resetTestDouble()

        setIntersectionObserverComponent(FakeIntersectionObserver as any)
        FakeIntersectionObserver.resetTestDouble()

        PpgPeakDetector.Class = FakePpgDetector
        FakePpgDetector.resetTestDouble()
        setPeakFinderFactory(findPeaksInThisThread)

        setSpeaker(FakeSpeaker)
        FakeSpeaker.resetTestDouble()
    }

    protected static countOnclickAssignmentsTo(elements: Element[]) {
        const onclick = Object.getOwnPropertyDescriptor(
            HTMLElement.prototype,
            'onclick'
        )!
        let numAssignments = 0

        for (const element of elements) {
            Object.defineProperty(element, 'onclick', {
                configurable: true,
                get: () => onclick.get!.call(element),
                set: (handler) => {
                    numAssignments++
                    onclick.set!.call(element, handler)
                },
            })
        }

        return () => numAssignments
    }

    private static giveJsdomTheTextCodingBrowsersHave() {
        globalThis.TextDecoder ??= NodeTextDecoder as typeof TextDecoder
        globalThis.TextEncoder ??= NodeTextEncoder as typeof TextEncoder
    }

    private static giveJsdomTheBlobReadingBrowsersHave() {
        Blob.prototype.arrayBuffer ??= function (this: Blob) {
            return new Promise<ArrayBuffer>((resolve) => {
                const reader = new FileReader()
                reader.onload = () => resolve(reader.result as ArrayBuffer)
                reader.readAsArrayBuffer(this)
            })
        }
    }
}
