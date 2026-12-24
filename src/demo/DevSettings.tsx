import React, { useState } from 'react'

import { SettingsIcon } from '../ui/components/DevicePanel'

const DevSettings: React.FC<DevSettingsProps> = ({
    maxMinutes,
    onGenerateMinutes,
}) => {
    const [isOpen, setIsOpen] = useState(false)
    const [minutes, setMinutes] = useState('15')

    const minutesOfData = Number(minutes)
    const mostMinutes = isOpen ? maxMinutes() : 0
    const canGenerate = minutesOfData > 0 && minutesOfData <= mostMinutes

    return (
        <div className="dev-settings">
            <button
                type="button"
                className="dev-settings__gear"
                aria-label="Dev settings"
                aria-expanded={isOpen}
                title="Dev settings"
                onClick={() => setIsOpen((wasOpen) => !wasOpen)}
            >
                <SettingsIcon />
            </button>
            {isOpen && (
                <div className="dev-settings__panel">
                    <span className="dev-settings__title">Dev settings</span>
                    <label className="dev-settings__field">
                        Minutes of data
                        <input
                            type="number"
                            min="1"
                            value={minutes}
                            onChange={(event) => setMinutes(event.target.value)}
                        />
                    </label>
                    <span className="dev-settings__hint">
                        {mostMinutes > 0
                            ? `Up to ${mostMinutes} min with these biosensors`
                            : 'Start streaming to generate data'}
                    </span>
                    <button
                        type="button"
                        className="control-button"
                        disabled={!canGenerate}
                        onClick={() => {
                            onGenerateMinutes(minutesOfData)
                            setIsOpen(false)
                        }}
                    >
                        Generate
                    </button>
                </div>
            )}
        </div>
    )
}

export default DevSettings

export interface DevSettingsProps {
    maxMinutes: () => number
    onGenerateMinutes: (minutes: number) => void
}
