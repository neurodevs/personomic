import React from 'react'

const PlaybackIcon: React.FC = () => (
    <svg
        className="playback-icon"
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
        <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.4" />
        <path d="M3.5 3.6v4.8h4.8" />
        <path d="M10 8.7v6.6l5.4-3.3z" fill="currentColor" />
    </svg>
)

export default PlaybackIcon
