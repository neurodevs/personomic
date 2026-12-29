import React, { useCallback, useRef, useState } from 'react'

import type { CytonExgType } from '@neurodevs/node-biosensors'

import displayNameOf from '../../functions/displayNameOf'
import familyOf from '../../functions/familyOf'
import { anyMuseName, biosensorNames } from '../hooks/useBiosensorChoices'
import CollapseToggle, {
    Toggle,
    useOwnToggleUnlessGiven,
} from './CollapseToggle'
import type { BiosignalDevice, DeviceStatus } from './StreamMonitor'
import IdentifierInput, {
    DeviceIdentifier,
    RememberedIdentifier,
    ScannedIdentifier,
} from './IdentifierInput'

const DevicePanel: React.FC<DevicePanelProps> = ({
    device,
    status,
    isStatusShown = true,
    onRemove,
    identifier,
    rememberedIdentifiers,
    scannedIdentifiers,
    takenIdentifiers,
    isScanning = false,
    onForgetIdentifier,
    onIdentifierChange,
    nickname = '',
    onNicknameChange,
    disabledStreams,
    onDisabledStreamsChange,
    exgType = 'ExG',
    onExgTypeChange,
    onMove,
    toggle,
    children,
}) => {
    const hasStreams = device.streams.length > 0

    const streamToggles = streamTogglesOf(device.name)
    const isSettingsOffered =
        (onDisabledStreamsChange !== undefined ||
            disabledStreams !== undefined) &&
        streamToggles.length > 0

    const [areSettingsOpen, setAreSettingsOpen] = useState(false)
    const toggleSettings = useCallback(
        () => setAreSettingsOpen((wasOpen) => !wasOpen),
        []
    )

    const isLocked = onIdentifierChange === undefined

    const isIdentifierShown =
        identifier !== undefined &&
        (isLocked
            ? (identifier.value || identifier.reported || '').trim() !== ''
            : status === 'disconnected')

    const isNicknameShown =
        onNicknameChange === undefined
            ? nickname.trim() !== ''
            : status === 'disconnected'

    const panel = useRef<HTMLElement>(null)
    const [dropPlacement, setDropPlacement] = useState<DropPlacement>()

    const carryKeyWhileDragged = (event: React.DragEvent) => {
        event.dataTransfer.setData(deviceDragType, device.key)
        event.dataTransfer.effectAllowed = 'move'
        if (panel.current) {
            event.dataTransfer.setDragImage(panel.current, 0, 0)
        }
    }

    const acceptDraggedDevice = (event: React.DragEvent) => {
        if (event.dataTransfer.types.includes(deviceDragType)) {
            event.preventDefault()
            setDropPlacement(dropPlacementAt(event))
        }
    }

    const stopAcceptingWhenLeft = (event: React.DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setDropPlacement(undefined)
        }
    }

    const moveDroppedDeviceHere = (event: React.DragEvent) => {
        const draggedKey = event.dataTransfer.getData(deviceDragType)
        setDropPlacement(undefined)

        if (draggedKey) {
            event.preventDefault()
            onMove?.(draggedKey, device.key, dropPlacementAt(event))
        }
    }

    const { isOpen: arePlotsShown, onToggle: togglePlots } =
        useOwnToggleUnlessGiven(toggle)

    const togglePlotsUnlessClickedOnContents = useCallback(
        (event: React.MouseEvent) => {
            const clicked = event.target as Element

            if (
                !clicked.closest(
                    `input, button, .${deviceStreamsClassName}, .${deviceSettingsClassName}`
                )
            ) {
                togglePlots()
            }
        },
        [togglePlots]
    )

    const removeDevice = useCallback(
        () => onRemove?.(device.key),
        [onRemove, device.key]
    )

    return (
        <section
            ref={panel}
            className={`stream-monitor__device stream-monitor__device--${status}${dropPlacement ? ` stream-monitor__device--drop-${dropPlacement}` : ''}`}
            onDragOver={onMove && acceptDraggedDevice}
            onDragLeave={onMove && stopAcceptingWhenLeft}
            onDrop={onMove && moveDroppedDeviceHere}
            data-testid={`device-${device.key}`}
            onClick={togglePlotsUnlessClickedOnContents}
        >
            <header className="stream-monitor__device-header">
                {onMove && (
                    <button
                        type="button"
                        className="stream-monitor__device-reorder"
                        aria-label={`Reorder ${device.label}`}
                        title="Drag to reorder"
                        draggable
                        onDragStart={carryKeyWhileDragged}
                    >
                        <GripIcon />
                    </button>
                )}
                {hasStreams && (
                    <CollapseToggle
                        label={`${device.label} plots`}
                        isExpanded={arePlotsShown}
                        onToggle={togglePlots}
                    />
                )}
                {isStatusShown && <DeviceStatusIndicator status={status} />}
                <span
                    className="stream-monitor__device-name"
                    title={displayNameOf(device.label)}
                >
                    {displayNameOf(device.label)}
                </span>
                {status === 'reconnecting' && (
                    <span className="stream-monitor__device-alert">
                        Signal lost. Reconnecting…
                    </span>
                )}
                {status === 'resuming' && (
                    <span className="stream-monitor__device-alert">
                        Reconnected. Starting streaming…
                    </span>
                )}
                {isNicknameShown && (
                    <NicknameInput
                        deviceLabel={device.label}
                        nickname={nickname}
                        isRecommended={identifier?.isRequired ?? false}
                        onChange={
                            onNicknameChange &&
                            ((value) => onNicknameChange(device.key, value))
                        }
                    />
                )}
                {isNicknameShown && !(identifier && isIdentifierShown) && (
                    <span
                        className="stream-monitor__device-identifier-spacer"
                        aria-hidden="true"
                    />
                )}
                {identifier && isIdentifierShown && (
                    <IdentifierInput
                        deviceLabel={device.label}
                        identifier={identifier}
                        remembered={rememberedFor(
                            device.name,
                            rememberedIdentifiers
                        )}
                        scanned={scannedIdentifiers}
                        taken={takenIdentifiers}
                        isScanning={isScanning}
                        onChange={
                            onIdentifierChange &&
                            ((value) => onIdentifierChange(device.key, value))
                        }
                        onForget={
                            onForgetIdentifier &&
                            ((value, deviceName) =>
                                onForgetIdentifier(deviceName, value))
                        }
                    />
                )}
                {hasStreams && (
                    <span className="stream-monitor__device-meta">
                        {device.streams.length} streams
                    </span>
                )}
                {isSettingsOffered && (
                    <button
                        type="button"
                        className="stream-monitor__device-settings-button"
                        aria-label={`${device.label} settings`}
                        aria-expanded={areSettingsOpen}
                        title="Settings"
                        onClick={toggleSettings}
                    >
                        <SettingsIcon />
                    </button>
                )}
                {onRemove && (
                    <button
                        type="button"
                        className="stream-monitor__device-remove"
                        aria-label={`Remove ${device.label}`}
                        title={`Remove ${device.label}`}
                        onClick={removeDevice}
                    >
                        <RemoveIcon />
                    </button>
                )}
            </header>
            {isSettingsOffered && areSettingsOpen && (
                <StreamSettings
                    deviceLabel={device.label}
                    toggles={streamToggles}
                    disabledStreams={disabledStreams ?? []}
                    onChange={
                        onDisabledStreamsChange &&
                        ((streams) =>
                            onDisabledStreamsChange(device.key, streams))
                    }
                    type={exgType}
                    onTypeChange={
                        onExgTypeChange &&
                        ((value) => onExgTypeChange(device.key, value))
                    }
                />
            )}
            {hasStreams && (
                <div className={deviceStreamsClassName} hidden={!arePlotsShown}>
                    {children}
                </div>
            )}
        </section>
    )
}

export default DevicePanel

export const deviceDragType = 'application/x-personomic-device'

function dropPlacementAt(event: React.DragEvent): DropPlacement {
    const { top, height } = event.currentTarget.getBoundingClientRect()

    return event.clientY < top + height / 2 ? 'before' : 'after'
}

export type DropPlacement = 'before' | 'after'

const deviceStreamsClassName = 'stream-monitor__device-streams'
const deviceSettingsClassName = 'stream-monitor__device-settings'

const museStreamToggles = togglesOf('EEG', 'PPG', 'Gyroscope', 'Accelerometer')

const rtorToggle = { label: 'R-to-R', streams: ['RtoR'] }

const polarHeartToggles = [
    { label: 'Heart rate', streams: ['HeartRate'] },
    rtorToggle,
]

const cytonExgTypeMeanings: Record<CytonExgType, string> = {
    ExG: 'Any biopotential',
    EEG: 'Electroencephalogram (Brain)',
    EMG: 'Electromyogram (Muscle)',
    ECG: 'Electrocardiogram (Heart)',
    EGG: 'Electrogastrogram (Stomach)',
    EOG: 'Electrooculogram (Eye movement)',
}

const streamTogglesByDevice: Record<string, StreamToggle[]> = {
    'Cognionics Quick-20r': togglesOf('EEG', 'Accelerometer'),
    'Govee Thermohygrometer H5074': togglesOf(
        'Temperature',
        'Humidity',
        'Battery'
    ),
    'Muse S Athena': [
        ...togglesOf('EEG', 'PPG'),
        coupledToggleOf('Accelerometer', 'Gyroscope'),
    ],
    'Muse S Gen 2': museStreamToggles,
    'Muse S Gen 1': museStreamToggles,
    'Muse 2': museStreamToggles,
    'Muse 1 Gen 2': museStreamToggles,
    'OpenBCI Cyton': [
        {
            label: 'ExG',
            streams: ['ExG'],
            types: cytonExgTypeMeanings,
        },
        ...togglesOf('Accelerometer'),
    ],
    'Polar H10': [...togglesOf('ECG', 'Accelerometer'), ...polarHeartToggles],
    'Polar H9': polarHeartToggles,
    'Zephyr BioHarness 3': [
        ...togglesOf('ECG', 'Accelerometer', 'Respiration'),
        rtorToggle,
    ],
}

function rememberedFor(
    deviceName: string,
    rememberedIdentifiers: Readonly<Record<string, readonly string[]>> = {}
): RememberedIdentifier[] {
    const deviceNames =
        deviceName === anyMuseName
            ? [
                  anyMuseName,
                  ...biosensorNames.filter(
                      (name) =>
                          name !== anyMuseName && familyOf(name) === 'Muse'
                  ),
              ]
            : [deviceName]

    const remembered: RememberedIdentifier[] = []

    for (const name of deviceNames) {
        for (const value of rememberedIdentifiers[name] ?? []) {
            if (!remembered.some((other) => other.value === value)) {
                remembered.push({ value, deviceName: name })
            }
        }
    }

    return remembered
}

function streamTogglesOf(deviceName: string) {
    return deviceName === anyMuseName
        ? museStreamToggles
        : (streamTogglesByDevice[deviceName] ?? [])
}

function coupledToggleOf(...streams: string[]): StreamToggle {
    return { label: streams.join(' + '), streams }
}

function togglesOf(...streams: string[]): StreamToggle[] {
    return streams.map((stream) => ({ label: stream, streams: [stream] }))
}

interface StreamToggle {
    label: string
    streams: string[]
    types?: Record<string, string>
}

export interface DevicePanelProps {
    device: BiosignalDevice
    status: DeviceStatus
    isStatusShown?: boolean
    onRemove?: (name: string) => void
    identifier?: DeviceIdentifier
    rememberedIdentifiers?: Readonly<Record<string, readonly string[]>>
    scannedIdentifiers?: readonly ScannedIdentifier[]
    takenIdentifiers?: readonly string[]
    isScanning?: boolean
    onForgetIdentifier?: (name: string, identifier: string) => void
    onIdentifierChange?: (name: string, value: string) => void
    nickname?: string
    onNicknameChange?: (name: string, value: string) => void
    disabledStreams?: readonly string[]
    onDisabledStreamsChange?: (name: string, streams: string[]) => void
    exgType?: string
    onExgTypeChange?: (name: string, exgType: string) => void
    onMove?: (key: string, toKey: string, placement: DropPlacement) => void
    toggle?: Toggle
    children?: React.ReactNode
}

const StreamSettings: React.FC<StreamSettingsProps> = ({
    deviceLabel,
    toggles,
    disabledStreams,
    onChange,
    type,
    onTypeChange,
}) => {
    const isOff = (toggle: StreamToggle) =>
        toggle.streams.some((stream) => disabledStreams.includes(stream))

    const numOn = toggles.filter((toggle) => !isOff(toggle)).length

    const turn = (changed: StreamToggle, isOn: boolean) =>
        onChange?.(
            toggles.flatMap((toggle) =>
                (toggle === changed ? !isOn : isOff(toggle))
                    ? toggle.streams
                    : []
            )
        )

    return (
        <fieldset className={deviceSettingsClassName}>
            <legend>Streams</legend>
            {toggles.map((toggle) => (
                <label
                    key={toggle.label}
                    className="stream-monitor__device-stream-toggle"
                >
                    <input
                        type="checkbox"
                        aria-label={`${deviceLabel} ${toggle.label}`}
                        checked={!isOff(toggle)}
                        disabled={
                            onChange === undefined ||
                            (!isOff(toggle) && numOn === 1)
                        }
                        onChange={(event) => turn(toggle, event.target.checked)}
                    />
                    {toggle.types && onTypeChange ? (
                        <span className="stream-monitor__device-stream-type-picker">
                            <span
                                className="stream-monitor__device-stream-type"
                                aria-hidden="true"
                            >
                                {type}
                            </span>
                            <ChevronIcon />
                            <select
                                aria-label={`${deviceLabel} ${toggle.label} type`}
                                value={type}
                                onChange={(event) =>
                                    onTypeChange(event.target.value)
                                }
                            >
                                {Object.entries(toggle.types).map(
                                    ([option, meaning]) => (
                                        <option key={option} value={option}>
                                            {`${option} — ${meaning}`}
                                        </option>
                                    )
                                )}
                            </select>
                        </span>
                    ) : toggle.types ? (
                        <span className="stream-monitor__device-stream-type">
                            {type}
                        </span>
                    ) : (
                        toggle.label
                    )}
                </label>
            ))}
        </fieldset>
    )
}

interface StreamSettingsProps {
    deviceLabel: string
    toggles: StreamToggle[]
    disabledStreams: readonly string[]
    onChange?: (streams: string[]) => void
    type: string
    onTypeChange?: (type: string) => void
}

export const SettingsIcon: React.FC = () => (
    <HeaderIcon size={14}>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </HeaderIcon>
)

const GripIcon: React.FC = () => (
    <HeaderIcon size={14}>
        <circle cx="9" cy="6" r="1" />
        <circle cx="15" cy="6" r="1" />
        <circle cx="9" cy="12" r="1" />
        <circle cx="15" cy="12" r="1" />
        <circle cx="9" cy="18" r="1" />
        <circle cx="15" cy="18" r="1" />
    </HeaderIcon>
)

const ChevronIcon: React.FC = () => (
    <HeaderIcon size={10}>
        <path d="M6 9l6 6 6-6" />
    </HeaderIcon>
)

export const RemoveIcon: React.FC = () => (
    <HeaderIcon size={15}>
        <path d="M6 6l12 12M18 6L6 18" />
    </HeaderIcon>
)

const HeaderIcon: React.FC<{ size: number; children: React.ReactNode }> = ({
    size,
    children,
}) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        {children}
    </svg>
)

const NicknameInput: React.FC<NicknameInputProps> = ({
    deviceLabel,
    nickname,
    isRecommended,
    onChange,
}) => (
    <input
        type="text"
        className="stream-monitor__device-nickname"
        aria-label={`${deviceLabel} nickname`}
        title="Device nickname"
        placeholder={
            isRecommended ? 'Nickname (recommended)' : 'Nickname (optional)'
        }
        value={nickname}
        readOnly={onChange === undefined}
        onChange={(event) => onChange?.(event.target.value)}
    />
)

interface NicknameInputProps {
    deviceLabel: string
    nickname: string
    isRecommended: boolean
    onChange?: (value: string) => void
}

const DeviceStatusIndicator: React.FC<{ status: DeviceStatus }> = ({
    status,
}) => (
    <span
        className={`stream-monitor__device-status stream-monitor__device-status--${status}`}
        aria-label={status}
        title={status}
    />
)
