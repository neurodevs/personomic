import React, { useState } from 'react'

import { ChevronIcon } from './CollapseToggle'

const XdfCard: React.FC<XdfCardProps> = ({ title, children }) => {
    const [isOpen, setIsOpen] = useState(false)

    return (
        <section className="xdf-card">
            <button
                type="button"
                className="xdf-card__header"
                aria-expanded={isOpen}
                title={isOpen ? 'Collapse' : 'Expand'}
                onClick={() => setIsOpen((wasOpen) => !wasOpen)}
            >
                <span className="xdf-card__chevron">
                    <ChevronIcon />
                </span>
                <FileIcon />
                {title}
            </button>
            {isOpen && <div className="xdf-card__contents">{children}</div>}
        </section>
    )
}

export default XdfCard

const FileIcon: React.FC = () => (
    <svg
        width={14}
        height={14}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
    </svg>
)

interface XdfCardProps {
    title: string
    children: React.ReactNode
}
