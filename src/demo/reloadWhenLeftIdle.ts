export default function reloadWhenLeftIdle(
    idleMs: number,
    page: IdlePage = { activity: window, reload: () => location.reload() }
) {
    let timeout = setTimeout(page.reload, idleMs)

    const startOver = () => {
        clearTimeout(timeout)
        timeout = setTimeout(page.reload, idleMs)
    }

    for (const eventName of activityEventNames) {
        page.activity.addEventListener(eventName, startOver, { passive: true })
    }

    return () => {
        clearTimeout(timeout)

        for (const eventName of activityEventNames) {
            page.activity.removeEventListener(eventName, startOver)
        }
    }
}

const activityEventNames = [
    'pointermove',
    'pointerdown',
    'keydown',
    'wheel',
    'touchstart',
]

export interface IdlePage {
    activity: EventTarget
    reload: () => void
}
