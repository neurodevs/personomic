export default function watchWhetherOutOfSight(
    onChange: (isOutOfSight: boolean) => void,
    page: WatchedPage = {
        root: document.documentElement,
        document,
        IntersectionObserver,
    }
) {
    let isOnScreen = true

    const report = () =>
        onChange(!isOnScreen || page.document.visibilityState === 'hidden')

    new page.IntersectionObserver((entries) => {
        isOnScreen = entries[entries.length - 1].isIntersecting
        report()
    }).observe(page.root)

    page.document.addEventListener('visibilitychange', report)
}

export interface WatchedPage {
    root: Element
    document: EventTarget & { visibilityState: string }
    IntersectionObserver: typeof IntersectionObserver
}
