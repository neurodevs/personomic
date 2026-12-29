import React, { useEffect, useRef, useState } from 'react'

import displayNameOf from '../../functions/displayNameOf'
import familyOf from '../../functions/familyOf'

export interface AddBiosensorButtonProps {
    names: readonly string[]
    addableNames?: readonly string[]
    counts?: Readonly<Record<string, number>>
    onAdd: (name: string) => void
    onRemove?: (name: string) => void
}

const AddBiosensorButton: React.FC<AddBiosensorButtonProps> = (
    props: AddBiosensorButtonProps
) => {
    const { names, addableNames = names, counts = {}, onAdd, onRemove } = props

    const [isOpen, setIsOpen] = useState(false)
    const containerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!isOpen) {
            return undefined
        }

        return closeOnEscapeOrClickOutside(containerRef.current!, () =>
            setIsOpen(false)
        )
    }, [isOpen])

    return (
        <div className="add-biosensor" ref={containerRef}>
            <button
                type="button"
                className="add-biosensor__button"
                aria-haspopup="menu"
                aria-expanded={isOpen}
                onClick={() => setIsOpen((wasOpen) => !wasOpen)}
            >
                + Add biosensor
            </button>
            {isOpen && (
                <ul className="add-biosensor__menu" role="menu">
                    {familiesOf(names).map((family, i) => (
                        <React.Fragment key={family[0]}>
                            {i > 0 && (
                                <li
                                    role="separator"
                                    className="add-biosensor__separator"
                                />
                            )}
                            {family.map((name) => {
                                const displayName = displayNameOf(name)
                                const count = counts[name] ?? 0
                                const isAddable = addableNames.includes(name)

                                return (
                                    <li
                                        key={name}
                                        role="none"
                                        className="add-biosensor__row"
                                    >
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="add-biosensor__option"
                                            disabled={!isAddable}
                                            onClick={() => onAdd(name)}
                                        >
                                            {displayName}
                                        </button>
                                        <span className="add-biosensor__stepper">
                                            <button
                                                type="button"
                                                className="add-biosensor__step"
                                                aria-label={`Remove a ${displayName}`}
                                                disabled={count === 0}
                                                onClick={() => onRemove?.(name)}
                                            >
                                                −
                                            </button>
                                            <span
                                                className="add-biosensor__count"
                                                aria-label={`Number of ${displayName}`}
                                            >
                                                {count}
                                            </span>
                                            <button
                                                type="button"
                                                className="add-biosensor__step"
                                                aria-label={`Add another ${displayName}`}
                                                disabled={!isAddable}
                                                onClick={() => onAdd(name)}
                                            >
                                                +
                                            </button>
                                        </span>
                                    </li>
                                )
                            })}
                        </React.Fragment>
                    ))}
                </ul>
            )}
        </div>
    )
}

export default AddBiosensorButton

function closeOnEscapeOrClickOutside(
    container: HTMLElement,
    close: () => void
) {
    const closeOnEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
            close()
        }
    }

    const closeOnClickOutside = (event: MouseEvent) => {
        if (!container.contains(event.target as Node)) {
            close()
        }
    }

    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('click', closeOnClickOutside)

    return () => {
        document.removeEventListener('keydown', closeOnEscape)
        document.removeEventListener('click', closeOnClickOutside)
    }
}

function familiesOf(names: readonly string[]) {
    const namesByFamily = new Map<string, string[]>()

    for (const name of names) {
        const family = menuFamilyOf(name)
        namesByFamily.set(family, [...(namesByFamily.get(family) ?? []), name])
    }

    return [...namesByFamily.values()]
}

function menuFamilyOf(name: string) {
    return name.startsWith('Polar ') ? 'Polar' : familyOf(name)
}
