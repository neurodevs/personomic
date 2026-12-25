import React from 'react'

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
    </button>
)

export default CollapseToggle

export const collapseToggleClassName = 'collapse-toggle'

export interface CollapseToggleProps {
    label: string
    isExpanded: boolean
    onToggle: () => void
}
