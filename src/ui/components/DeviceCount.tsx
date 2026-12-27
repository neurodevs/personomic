import React, { useEffect, useId, useState } from 'react'

import displayNameOf from '../../functions/displayNameOf'
import InfoIcon from './InfoIcon'

const DeviceCount: React.FC<DeviceCountProps> = ({ deviceNames }) => {
    const [position, setPosition] = useState<React.CSSProperties>()
    const tooltipId = useId()

    const show = ({ currentTarget }: React.SyntheticEvent<HTMLElement>) =>
        setPosition(positionBeside(currentTarget.getBoundingClientRect()))
    const hide = () => setPosition(undefined)

    useEffect(() => {
        if (!position) {
            return undefined
        }

        window.addEventListener('scroll', hide, true)
        return () => window.removeEventListener('scroll', hide, true)
    }, [position])

    if (deviceNames.length === 0) {
        return null
    }

    return (
        <>
            <button
                type="button"
                className="device-count"
                aria-describedby={position && tooltipId}
                onMouseEnter={show}
                onMouseLeave={hide}
                onFocus={show}
                onBlur={hide}
                onClick={show}
                onKeyDown={({ key }) => key === 'Escape' && hide()}
            >
                {deviceNames.length}{' '}
                {deviceNames.length === 1 ? 'device' : 'devices'}
                <InfoIcon />
            </button>
            {position && (
                <div
                    id={tooltipId}
                    role="tooltip"
                    className="signal-flow__tooltip device-count__tooltip"
                    style={position}
                >
                    <ul className="signal-flow__tooltip-list">
                        {deviceNames.map((name, index) => (
                            <li key={index}>{fullNameOf(name)}</li>
                        ))}
                    </ul>
                </div>
            )}
        </>
    )
}

export default DeviceCount

const gap = 6

// Fixed to the window, since the table would cut off anything inside it.
function positionBeside({ left, top, bottom }: DOMRect) {
    const isInLowerHalf = bottom > window.innerHeight / 2

    return isInLowerHalf
        ? { left, bottom: window.innerHeight - top + gap }
        : { left, top: bottom + gap }
}

function fullNameOf(deviceName: string) {
    return deviceName === 'Muse'
        ? 'Muse (model not recorded)'
        : displayNameOf(deviceName)
}

export interface DeviceCountProps {
    deviceNames: string[]
}
