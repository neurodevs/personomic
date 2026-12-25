import React, { useRef, useState } from 'react'

const ExpandControls: React.FC<ExpandControlsProps> = ({
    canCollapseLevel,
    isAllOpen,
    canExpandLevel,
    onCollapseLevel,
    onToggleAll,
    onExpandLevel,
}) => (
    <>
        <button
            type="button"
            className="control-button"
            aria-label="Collapse one level"
            disabled={!canCollapseLevel}
            onClick={onCollapseLevel}
        >
            −
        </button>
        <button type="button" className="control-button" onClick={onToggleAll}>
            {isAllOpen ? 'Collapse all' : 'Expand all'}
        </button>
        <button
            type="button"
            className="control-button"
            aria-label="Expand one level"
            disabled={!canExpandLevel}
            onClick={onExpandLevel}
        >
            +
        </button>
    </>
)

export default ExpandControls

export function useExpandLevels(
    levels: string[][],
    { startsOpen = false }: { startsOpen?: boolean } = {}
) {
    const [flippedKeys, setFlippedKeys] = useState<Set<string>>(new Set())

    const isOpen = (key: string) => flippedKeys.has(key) !== startsOpen

    const setAreOpen = (keys: string[], areOpen: boolean) =>
        setFlippedKeys((previous) => {
            const next = new Set(previous)
            keys.forEach((key) =>
                next[areOpen === startsOpen ? 'delete' : 'add'](key)
            )
            return next
        })

    const allKeys = levels.flat()
    const isAllOpen = allKeys.length > 0 && allKeys.every(isOpen)

    const nextLevelToExpand = levels.findIndex((level) => !level.every(isOpen))
    const nextLevelToCollapse = levels.findLastIndex((level) =>
        level.some((key) => isShownOpen(key, isOpen))
    )

    const handlers = useUnchangingHandlers({
        onCollapseLevel: () =>
            setAreOpen(levels.slice(nextLevelToCollapse).flat(), false),
        onToggleAll: () => setAreOpen(allKeys, !isAllOpen),
        onExpandLevel: () =>
            setAreOpen(levels.slice(0, nextLevelToExpand + 1).flat(), true),
    })

    const controls: ExpandControlsProps = {
        canCollapseLevel: nextLevelToCollapse !== -1,
        isAllOpen,
        canExpandLevel: nextLevelToExpand !== -1,
        ...handlers,
    }

    const onToggleByKey = useRef(new Map<string, () => void>())

    const onToggleOf = (key: string) => {
        const onToggle =
            onToggleByKey.current.get(key) ??
            (() => setFlippedKeys((previous) => withFlipped(previous, key)))

        onToggleByKey.current.set(key, onToggle)
        return onToggle
    }

    const toggleOf = (key: string) => ({
        isOpen: isOpen(key),
        onToggle: onToggleOf(key),
    })

    return { controls, toggleOf }
}

function useUnchangingHandlers(latest: ExpandHandlers): ExpandHandlers {
    const latestRef = useRef(latest)
    latestRef.current = latest

    const [handlers] = useState<ExpandHandlers>(() => ({
        onCollapseLevel: () => latestRef.current.onCollapseLevel(),
        onToggleAll: () => latestRef.current.onToggleAll(),
        onExpandLevel: () => latestRef.current.onExpandLevel(),
    }))

    return handlers
}

function withFlipped(keys: Set<string>, key: string) {
    const next = new Set(keys)
    next[next.has(key) ? 'delete' : 'add'](key)
    return next
}

function isShownOpen(key: string, isOpen: (key: string) => boolean) {
    const parts = key.split('/')
    return parts.every((_, depth) =>
        isOpen(parts.slice(0, depth + 1).join('/'))
    )
}

interface ExpandHandlers {
    onCollapseLevel: () => void
    onToggleAll: () => void
    onExpandLevel: () => void
}

export interface ExpandControlsProps extends ExpandHandlers {
    canCollapseLevel: boolean
    isAllOpen: boolean
    canExpandLevel: boolean
}
