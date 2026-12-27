import React from 'react'

const InfoIcon: React.FC = () => (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
        <circle
            cx="8"
            cy="8"
            r="7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
        />
        <circle cx="8" cy="4.8" r="0.9" fill="currentColor" />
        <path
            d="M8 7.2v4.6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
        />
    </svg>
)

export default InfoIcon
