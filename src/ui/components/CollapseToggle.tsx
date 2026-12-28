import React, { useCallback, useState } from 'react'

const CollapseToggle: React.FC<CollapseToggleProps> = ({
    label,
    isExpanded,
    onToggle,
}) => (
    <button
        type="button"
        className={collapseToggleClassName}
        aria-label={label}
        aria-expanded={isExpanded}
        title={isExpanded ? 'Collapse' : 'Expand'}
        onClick={onToggle}
    >
        <ChevronIcon />
    </button>
)

export default CollapseToggle

export const ChevronIcon: React.FC = () => (
    <svg
        width={14}
        height={14}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path d="M6 9l6 6 6-6" />
    </svg>
)

export const collapseToggleClassName = 'collapse-toggle'

export function useOwnToggleUnlessGiven(given?: Toggle): Toggle {
    const [isOpen, setIsOpen] = useState(true)
    const onToggle = useCallback(() => setIsOpen((wasOpen) => !wasOpen), [])

    return given ?? { isOpen, onToggle }
}

export interface Toggle {
    isOpen: boolean
    onToggle: () => void
}

export interface CollapseToggleProps {
    label: string
    isExpanded: boolean
    onToggle: () => void
}
