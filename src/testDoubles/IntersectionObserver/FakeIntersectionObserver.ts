export default class FakeIntersectionObserver {
    public static instances: FakeIntersectionObserver[] = []

    public observed: Element[] = []
    public options?: IntersectionObserverInit
    public isDisconnected = false

    private callback: IntersectionObserverCallback

    public constructor(
        callback: IntersectionObserverCallback,
        options?: IntersectionObserverInit
    ) {
        this.callback = callback
        this.options = options
        FakeIntersectionObserver.instances.push(this)
    }

    public observe(element: Element) {
        this.observed.push(element)
    }

    public unobserve(element: Element) {
        this.observed = this.observed.filter((other) => other !== element)
    }

    public disconnect() {
        this.isDisconnected = true
    }

    public report(changes: { target: Element; isIntersecting: boolean }[]) {
        this.callback(
            changes as IntersectionObserverEntry[],
            this as unknown as IntersectionObserver
        )
    }

    public static get latest() {
        return this.instances[this.instances.length - 1]
    }

    public static resetTestDouble() {
        this.instances = []
    }
}
