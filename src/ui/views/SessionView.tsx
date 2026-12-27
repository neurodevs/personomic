import React, { useEffect, useRef, useState } from 'react'

import familyOf from '../../functions/familyOf'
import readXdfRecording, { Recording } from '../../functions/readXdfRecording'
import { RecordingReport } from '../../functions/reportOnRecording'
import sendToOrchestrator, {
    orchestratorUnreachableMessage,
} from '../../functions/sendToOrchestrator'
import AddBiosensorButton from '../components/AddBiosensorButton'
import BiosensorsSection from '../components/BiosensorsSection'
import PlaybackControls from '../components/PlaybackControls'
import PlaybackIcon from '../components/PlaybackIcon'
import PlayRecordingButton, {
    RecordingPicker,
} from '../components/PlayRecordingButton'
import {
    defaultRecordDirectory,
    defaultRecordName,
    now,
    recordFileSuffixFor,
} from '../components/RecordPathFields'
import ProtocolForm from '../components/ProtocolForm'
import { defaultCueVoice } from '../components/PlannedEvents'
import ProtocolPhases, { Phase } from '../components/ProtocolPhases'
import RecordXdfControls, {
    RecordXdfControlsProps,
} from '../components/RecordXdfControls'
import SavedRecording from '../components/SavedRecording'
import StreamMonitor, {
    PlaybackProgress,
    PlaybackSeek,
    retryTimer,
    StreamOptions,
} from '../components/StreamMonitor'
import { Downsampling } from '../components/StreamPlot'
import useBiosensorChoices, {
    biosensorNames,
    anyMuseName,
    DeviceRequest,
    identifierLabels,
    requestedFrom,
    SelectedDevice,
    selectedFrom,
} from '../hooks/useBiosensorChoices'
import useDirectoryBrowser from '../hooks/useDirectoryBrowser'
import useWarningBeforeLeaving from '../hooks/useWarningBeforeLeaving'
import {
    displayNameOf,
    fileContentsOf,
    hasUnsavedChanges,
    isSameProtocolName,
    recordDirectoryFor,
    revealProtocol,
    Protocol,
    ProtocolFile,
} from './ProtocolsView'

const recordDirectoryStorageKey = 'personomic.recordDirectory'

const streamOptions: Record<string, StreamOptions> = {
    EEG: {
        bandPowers: { windowSeconds: 4, channelsLeftOut: ['AUX'] },
    },
    PPG: {
        detectPeaks: {
            channels: [
                'INFRARED',
                'OPTICS_RO_NIR',
                'OPTICS_RO_RED',
                'OPTICS_RI_RED',
            ],
            heartRateWindowSeconds: 30,
            hrvWindowSeconds: 300,
            hrvProvisionalAfterSeconds: 30,
        },
    },
    Temperature: { units: '°C' },
    Humidity: { yLimits: { min: 0, max: 100 }, units: '%' },
    Battery: { yLimits: { min: 0, max: 100 }, units: '%' },
}

const chooseRecordingMessage = 'Choose an XDF recording to see its biosensors.'

const intermittentWindowSeconds = 120

// As long as the fade in styles.css.
const endingMs = 400

const windowSecondsByDevice: Record<string, number> = {
    'Govee Thermohygrometer H5074': intermittentWindowSeconds,
}

const sessionModeLabels: Record<SessionMode, string> = {
    live: 'Live',
    playback: 'Playback',
}

const sessionModes = Object.keys(sessionModeLabels) as SessionMode[]

const sessionButtonLabels: Record<SessionState, string> = {
    unlocked: 'Connect',
    connecting: 'Connecting…',
    locked: 'Stop',
    playing: 'Stop',
}

export interface SessionViewProps {
    downsampling?: Downsampling
    isDemo?: boolean
    recordingToPlay?: File
    protocolFiles?: ProtocolFile[]
    onProtocolFilesChange?: (
        change: (files: ProtocolFile[]) => ProtocolFile[]
    ) => void
}

const SessionView: React.FC<SessionViewProps> = (props: SessionViewProps) => {
    const {
        downsampling,
        isDemo = false,
        recordingToPlay,
        protocolFiles = [],
        onProtocolFilesChange,
    } = props

    const [devices, setDevices] = useState<SelectedDevice[]>([])
    const [isRecordEnabled, setIsRecordEnabled] = useState(false)
    const [recordDirectory, setRecordDirectory] = useState(
        rememberedRecordDirectory
    )
    const [recordName, setRecordName] = useState(defaultRecordName)
    const [recordStartedAt, setRecordStartedAt] = useState<Date>()
    const [xdfRecordPath, setXdfRecordPath] = useState<string>()
    const [xdfHeaderInfo, setXdfHeaderInfo] = useState<XdfHeaderInfo>()
    const [session, setSession] = useState<SessionState>('unlocked')
    const [sessionError, setSessionError] = useState<string>()
    const [stopProgress, setStopProgress] = useState<string>()
    const [isEnding, setIsEnding] = useState(false)
    const [savedRecordPath, setSavedRecordPath] = useState<string>()
    const [recordingReport, setRecordingReport] = useState<RecordingReport>()
    const [isCheckingSensors, setIsCheckingSensors] = useState(false)
    const [numMonitorResets, setNumMonitorResets] = useState(0)
    const [reportedIdentifiers, setReportedIdentifiers] = useState<
        Record<string, string>
    >({})

    const rememberReportedIdentifier = (key: string, identifier: string) =>
        setReportedIdentifiers((previous) =>
            previous[key] === identifier
                ? previous
                : { ...previous, [key]: identifier }
        )
    const [playing, setPlaying] = useState<PlayingRecording>()
    const [playbackSpeed, setPlaybackSpeed] = useState(1)
    const [isLooping, setIsLooping] = useState(false)
    const [isPositionHeld, setIsPositionHeld] = useState(false)
    const [isPaused, setIsPaused] = useState(false)
    const [mode, setMode] = useState<SessionMode>('live')
    const [protocolFileName, setProtocolFileName] = useState<string>()
    const [isEditingProtocol, setIsEditingProtocol] = useState(false)
    const [protocolName, setProtocolName] = useState('')
    const [protocolSavedTo, setProtocolSavedTo] = useState<string>()
    const [phases, setPhases] = useState<Phase[]>([])
    const [voice, setVoice] = useState(defaultCueVoice)

    const isLocked = session !== 'unlocked'
    const isPlaying = session === 'playing'
    const isLive = mode === 'live'
    const isChoosingRecording = mode === 'playback' && !isPlaying
    const recordingPicker = useRef<RecordingPicker>(null)
    const latestStartRef = useRef<StartAttempt>({ isCancelled: false })
    const latestStopRef = useRef<object>(undefined)
    const monitoredNames = isChoosingRecording
        ? []
        : devices.map(({ name }) => name)

    const savedProtocolFiles = protocolFiles.filter(
        ({ fileName }) => fileName !== undefined
    )
    const chosenProtocolFile = savedProtocolFiles.find(
        ({ fileName }) => fileName === protocolFileName
    )
    const isProtocolLocked =
        chosenProtocolFile !== undefined && !isEditingProtocol
    const canChangeDevices = isLive && !isLocked && !isProtocolLocked

    const editedProtocol = protocolEditedFrom({
        name: protocolName,
        devices,
        recordXdf: isRecordEnabled,
        recordDirectory,
        recordFileStub: recordName,
        voice,
        phases,
    })

    const isProtocolRenamed =
        chosenProtocolFile !== undefined &&
        !isSameProtocolName(protocolName, chosenProtocolFile.protocol.name)
    const hasUnsavedProtocolEdits =
        chosenProtocolFile !== undefined &&
        isEditingProtocol &&
        hasUnsavedChanges({
            protocol: editedProtocol,
            savedProtocol: chosenProtocolFile.savedProtocol,
        })

    useWarningBeforeLeaving(hasUnsavedProtocolEdits)

    const canSaveAsProtocol =
        isLive &&
        !isLocked &&
        !isEditingProtocol &&
        chosenProtocolFile === undefined &&
        hasUnsavedChanges({
            protocol: { ...editedProtocol, name: '' },
            savedProtocol: { name: '', devices: [] },
        })

    const protocolWithSameName = savedProtocolFiles.find(
        (file) =>
            file !== chosenProtocolFile &&
            isSameProtocolName(protocolName, file.protocol.name)
    )

    const resetMonitor = () => setNumMonitorResets((previous) => previous + 1)

    const finishEnding = () => {
        setIsEnding(false)
        resetMonitor()
    }

    useEffect(() => {
        if (!isEnding) {
            return undefined
        }

        const id = retryTimer.set(finishEnding, endingMs)
        return () => retryTimer.clear(id)
    }, [isEnding])

    const {
        deviceNames,
        addableNames,
        deviceCounts,
        addDevice,
        removeLastDeviceNamed,
        removeDevice,
        setIdentifierValue,
        setNickname,
        nicknames,
        setDisabledStreams,
        disabledStreams,
        setExgType,
        exgTypes,
        identifiers,
        scanningDeviceNames,
        scannedIdentifiers,
        takenIdentifiers,
        deviceRequests,
        rememberedIdentifiers,
        rememberIdentifiersOf,
        forgetIdentifier,
    } = useBiosensorChoices({
        devices,
        changeDevices: setDevices,
        isLocked: isLocked || isChoosingRecording,
    })

    const chooseProtocol = (fileName: string) => {
        const file = savedProtocolFiles.find(
            (other) => other.fileName === fileName
        )

        setProtocolFileName(file?.fileName)
        setProtocolSavedTo(undefined)

        if (file) {
            fillFrom(file.protocol)
        } else {
            setRecordDirectory(rememberedRecordDirectory())
            setPhases([])
            setVoice(defaultCueVoice)
        }
    }

    const fillFrom = (protocol: Protocol) => {
        const { devices, recordXdf, recordDirectory, recordFileStub } = protocol

        setDevices(devices)
        setPhases(protocol.phases ?? [])
        setVoice(protocol.voice || defaultCueVoice)
        setIsRecordEnabled(recordXdf ?? false)

        setRecordDirectory(recordDirectory || recordDirectoryFor(protocol))

        if (recordFileStub) {
            setRecordName(recordFileStub)
        }
    }

    const editProtocol = () => {
        setIsEditingProtocol(true)
        setProtocolName(chosenProtocolFile!.protocol.name)
        setProtocolSavedTo(undefined)
    }

    const startSavingAsProtocol = () => {
        setIsEditingProtocol(true)
        setProtocolName('')
        setProtocolSavedTo(undefined)
    }

    const cancelEditingProtocol = () => {
        if (chosenProtocolFile) {
            fillFrom(chosenProtocolFile.protocol)
        }

        setIsEditingProtocol(false)
    }

    const saveProtocol = () => {
        const protocol = editedProtocol

        setSessionError(undefined)

        sendToOrchestrator<{ fileName?: string; filePath?: string }>(
            {
                command: 'saveProtocol',
                fileName: isProtocolRenamed
                    ? undefined
                    : chosenProtocolFile?.fileName,
                protocol: fileContentsOf(protocol),
            },
            {
                onReply: ({ error, fileName, filePath }) => {
                    setSessionError(error)

                    if (fileName) {
                        onProtocolFilesChange?.((previous) =>
                            withSavedProtocol(previous, {
                                fileName,
                                protocol,
                                savedProtocol: protocol,
                            })
                        )
                        setProtocolFileName(fileName)
                        setIsEditingProtocol(false)
                        setProtocolSavedTo(filePath ?? fileName)
                    }
                },
                onUnreachable: () =>
                    setSessionError(orchestratorUnreachableMessage),
            }
        )
    }

    const rememberRecordDirectory = (directory: string) => {
        setRecordDirectory(directory)
        localStorage.setItem(recordDirectoryStorageKey, directory)
    }

    const { isBrowsing, browse: browseForRecordDirectory } =
        useDirectoryBrowser(rememberRecordDirectory, setSessionError)

    const revealRecording = () => {
        setSessionError(undefined)

        sendToOrchestrator<OrchestratorReply>(
            { command: 'revealRecording' },
            {
                onReply: ({ error }) => setSessionError(error),
                onUnreachable: () =>
                    setSessionError(orchestratorUnreachableMessage),
            }
        )
    }

    const deleteRecording = (savedRecordPath: string) => {
        setSessionError(undefined)
        setSavedRecordPath(undefined)

        const showAgainWith = (error: string) => {
            setSavedRecordPath(savedRecordPath)
            setSessionError(error)
        }

        sendToOrchestrator<OrchestratorReply>(
            { command: 'deleteRecording', savedRecordPath },
            {
                onReply: ({ error }) => error && showAgainWith(error),
                onUnreachable: () =>
                    showAgainWith(orchestratorUnreachableMessage),
            }
        )
    }

    const restoreRunningSession = (running: RunningSession) => {
        const { devices, xdfRecordPath, xdfHeaderInfo } = running

        setDevices(selectedFrom(devices))
        setIsRecordEnabled(xdfRecordPath !== undefined)
        setXdfRecordPath(xdfRecordPath)
        setXdfHeaderInfo(xdfHeaderInfo)
        setSession('locked')
    }

    useEffect(() => {
        sendToOrchestrator<OrchestratorReply>(
            { command: 'status' },
            {
                onReply: ({ devices, xdfRecordPath, xdfHeaderInfo }) => {
                    if (devices) {
                        restoreRunningSession({
                            devices,
                            xdfRecordPath,
                            xdfHeaderInfo,
                        })
                    }
                },
                onUnreachable: () => {},
            }
        )
    }, [])

    const connectDevices = () => {
        const indistinguishable =
            nameOfDevicesWithoutOwnIdentifier(deviceRequests)

        if (indistinguishable) {
            setSessionError(
                `Must give each ${familyOf(indistinguishable)} its own ${identifierLabels[indistinguishable]}!`
            )
            return
        }

        if (isEnding) {
            finishEnding()
        }

        const startedAt = now()
        const attempt: StartAttempt = { isCancelled: false }

        rememberIdentifiersOf(deviceRequests)
        setReportedIdentifiers({})
        latestStartRef.current = attempt
        setSession('connecting')
        setIsCheckingSensors(true)
        setSessionError(undefined)
        setRecordStartedAt(startedAt)
        setSavedRecordPath(undefined)

        sendToOrchestrator<OrchestratorReply>(
            {
                command: 'start',
                devices: deviceRequests.map(requestedFrom),
                xdfRecordPath: isRecordEnabled
                    ? recordPathFor(recordDirectory, recordName, startedAt)
                    : undefined,
                ...(chosenProtocolFile && {
                    protocol: fileContentsOf({
                        ...editedProtocol,
                        name: isEditingProtocol
                            ? editedProtocol.name
                            : chosenProtocolFile.protocol.name,
                    }),
                }),
            },
            {
                onReply: ({
                    error,
                    warning,
                    devices,
                    xdfRecordPath,
                    xdfHeaderInfo,
                }) => {
                    if (attempt.isCancelled) {
                        return
                    }

                    if (devices) {
                        setDevices(selectedFrom(devices))
                    }

                    setSessionError(error ?? warning)
                    setXdfRecordPath(xdfRecordPath)
                    setXdfHeaderInfo(xdfHeaderInfo)
                    setSession(error ? 'unlocked' : 'locked')

                    if (error) {
                        resetMonitor()
                    }
                },
                onUnreachable: () => {
                    if (attempt.isCancelled) {
                        return
                    }

                    setSessionError(orchestratorUnreachableMessage)
                    setSession('unlocked')
                },
            }
        )
    }

    const cancelConnecting = () => {
        latestStartRef.current.isCancelled = true
        stopInBackground('Cancelling…')
    }

    const stopSession = () =>
        stopInBackground(
            xdfRecordPath && !isDemo ? 'Saving recording…' : 'Disconnecting…'
        )

    const stopInBackground = (progress: string) => {
        const stop = {}
        latestStopRef.current = stop

        setStopProgress(progress)
        setSavedRecordPath(undefined)
        unlockSession()
        setIsEnding(true)

        stopOrchestrator(({ error, savedRecordPath, report }) => {
            if (latestStopRef.current === stop) {
                setStopProgress(undefined)
                setSavedRecordPath(savedRecordPath)
                setRecordingReport(report)
            }

            if (error) {
                setSessionError(error)
            }
        })
    }

    const unlockSession = () => {
        setXdfRecordPath(undefined)
        setXdfHeaderInfo(undefined)
        setSession('unlocked')
    }

    const stopOrchestrator = (onStopped: (reply: StopReply) => void) => {
        setSessionError(undefined)

        sendToOrchestrator<OrchestratorReply>(
            { command: 'stop' },
            {
                onReply: onStopped,
                onUnreachable: () =>
                    onStopped({ error: orchestratorUnreachableMessage }),
            }
        )
    }

    const playRecordingIn = async (file: File) => {
        setSessionError(undefined)

        try {
            const recording = readXdfRecording(await file.arrayBuffer())

            if (recording.devices.length === 0) {
                throw new Error('It holds no samples.')
            }

            setPlaying({
                fileName: file.name,
                recording,
                devicesChosenBefore: playing?.devicesChosenBefore ?? devices,
                hasEnded: false,
            })
            setPlaybackSpeed(1)
            setIsPaused(false)
            setDevices(
                recording.devices.map(({ deviceName, nickname = '' }) => ({
                    name: deviceName,
                    identifier: '',
                    nickname,
                    disabledStreams: [],
                }))
            )
            setSession('playing')
            resetMonitor()
        } catch (err) {
            setSessionError(
                `Could not play ${file.name}. ${(err as Error).message}`
            )
        }
    }

    useEffect(() => {
        if (!recordingToPlay) {
            return
        }

        if (isEditingProtocol) {
            setSessionError(
                `Finish editing the protocol before playing ${recordingToPlay.name}.`
            )
        } else if (isLocked && !isPlaying) {
            setSessionError(
                `Stop the session before playing ${recordingToPlay.name}.`
            )
        } else {
            setMode('playback')
            void playRecordingIn(recordingToPlay)
        }
    }, [recordingToPlay])

    const stopPlaying = () => {
        setDevices(playing?.devicesChosenBefore ?? [])
        setPlaying(undefined)
        setSession('unlocked')
        resetMonitor()
    }

    const endSession = isPlaying ? stopPlaying : stopSession

    const showPlaybackProgress = (progress: PlaybackProgress) =>
        setPlaying((previous) => previous && { ...previous, progress })

    const markPlaybackEnded = () =>
        setPlaying((previous) => previous && { ...previous, hasEnded: true })

    const replay = () => {
        setIsPaused(false)
        seek(0)
    }

    const seek = (seconds: number) => {
        setPlaying(
            (previous) =>
                previous && {
                    ...previous,
                    hasEnded: false,
                    seek: { seconds },
                    progress: previous.progress && {
                        ...previous.progress,
                        elapsedSeconds: seconds,
                    },
                }
        )
    }

    const recordControls: RecordXdfControlsProps = {
        isOn: isRecordEnabled,
        onIsOnChange: setIsRecordEnabled,
        xdfRecordPath,
        onRevealRecording: revealRecording,
        isDemo,
        directory: recordDirectory,
        directoryPlaceholder: isEditingProtocol
            ? recordDirectoryFor({ name: protocolName, devices: [] })
            : undefined,
        name: recordName,
        isLocked,
        isBrowsing,
        startedAt: session === 'connecting' ? recordStartedAt : undefined,
        onDirectoryChange: isEditingProtocol
            ? setRecordDirectory
            : rememberRecordDirectory,
        onNameChange: setRecordName,
        onBrowse: browseForRecordDirectory,
    }

    return (
        <>
            <div className="connect-devices">
                {!isChoosingRecording && (
                    <button
                        type="button"
                        className="connect-devices__button"
                        disabled={
                            session === 'connecting' || deviceNames.length === 0
                        }
                        onClick={isLocked ? endSession : connectDevices}
                    >
                        {sessionButtonLabelFor(session, deviceNames)}
                    </button>
                )}
                {session === 'connecting' && (
                    <button
                        type="button"
                        className="connect-devices__button"
                        onClick={cancelConnecting}
                    >
                        Cancel
                    </button>
                )}
                {isChoosingRecording && (
                    <PlayRecordingButton
                        ref={recordingPicker}
                        onChoose={(file) => void playRecordingIn(file)}
                    />
                )}
                <div
                    className="session-mode"
                    role="radiogroup"
                    aria-label="Session mode"
                >
                    {sessionModes.map((id) => (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            className="session-mode__option"
                            aria-checked={mode === id}
                            disabled={isLocked || isEditingProtocol}
                            onClick={() => setMode(id)}
                        >
                            {id === 'playback' && <PlaybackIcon />}
                            {sessionModeLabels[id]}
                        </button>
                    ))}
                </div>
                {isLive && (
                    <select
                        className="session-protocol__select"
                        aria-label="Protocol"
                        value={chosenProtocolFile?.fileName ?? ''}
                        disabled={isLocked || isEditingProtocol}
                        onChange={(event) => chooseProtocol(event.target.value)}
                    >
                        <option value="">No protocol</option>
                        {savedProtocolFiles.map(({ fileName, protocol }) => (
                            <option key={fileName} value={fileName}>
                                {displayNameOf(protocol)}
                            </option>
                        ))}
                    </select>
                )}
                {isLive &&
                    chosenProtocolFile &&
                    !isEditingProtocol &&
                    !isLocked && (
                        <button
                            type="button"
                            className="session-protocol__button"
                            onClick={editProtocol}
                        >
                            Edit protocol
                        </button>
                    )}
                {canSaveAsProtocol && (
                    <button
                        type="button"
                        className="session-protocol__button"
                        onClick={startSavingAsProtocol}
                    >
                        Save as protocol
                    </button>
                )}
                {isLive && (
                    <>
                        {chosenProtocolFile && isEditingProtocol && (
                            <>
                                <span className="session-protocol__heading">
                                    Editing protocol
                                    {hasUnsavedProtocolEdits && (
                                        <span
                                            className="session-protocol__unsaved"
                                            role="img"
                                            aria-label="Unsaved changes"
                                            title="Unsaved changes"
                                        />
                                    )}
                                </span>
                            </>
                        )}
                        {protocolSavedTo && (
                            <span
                                className="session-protocol__saved"
                                role="status"
                            >
                                Saved to{' '}
                                <button
                                    type="button"
                                    className="saved-path"
                                    title="Show in Finder"
                                    onClick={() =>
                                        revealProtocol(
                                            chosenProtocolFile!.fileName!,
                                            setSessionError
                                        )
                                    }
                                >
                                    {protocolSavedTo}
                                </button>
                            </span>
                        )}
                    </>
                )}
                {playing && (
                    <PlaybackControls
                        fileName={playing.fileName}
                        hasEnded={playing.hasEnded}
                        progress={playing.progress}
                        speed={playbackSpeed}
                        onReplay={replay}
                        onSeek={seek}
                        isPaused={isPaused}
                        onPause={() => setIsPaused(true)}
                        onPlay={() => setIsPaused(false)}
                        isLooping={isLooping}
                        onLoopChange={setIsLooping}
                        onHold={() => setIsPositionHeld(true)}
                        onRelease={() => setIsPositionHeld(false)}
                        onSpeedChange={setPlaybackSpeed}
                    />
                )}
                {isLive && !isEditingProtocol && (
                    <ControlGroup
                        isOnOwnLine={
                            isRecordEnabled || xdfRecordPath !== undefined
                        }
                    >
                        <RecordXdfControls {...recordControls} />
                    </ControlGroup>
                )}
                {stopProgress && (
                    <span
                        className="connect-devices__stop-progress"
                        role="status"
                    >
                        {stopProgress}
                    </span>
                )}
                {savedRecordPath && (
                    <SavedRecording
                        key={savedRecordPath}
                        path={savedRecordPath}
                        isShown={!isLocked}
                        report={recordingReport}
                        onReveal={revealRecording}
                        onHide={() => setSavedRecordPath(undefined)}
                        onDelete={() => deleteRecording(savedRecordPath)}
                    />
                )}
                {sessionError && (
                    <span className="connect-devices__error" role="alert">
                        {sessionError}
                    </span>
                )}
            </div>
            <div className="card">
                <ProtocolForm
                    isOpen={isEditingProtocol}
                    name={protocolName}
                    namePlaceholder="Protocol name"
                    onNameChange={setProtocolName}
                    takenName={
                        protocolWithSameName &&
                        displayNameOf(protocolWithSameName.protocol)
                    }
                    record={recordControls}
                    saveLabel={isProtocolRenamed ? 'Save as new' : 'Save'}
                    isSaveDisabled={protocolWithSameName !== undefined}
                    onSave={saveProtocol}
                    onCancel={cancelEditingProtocol}
                >
                    <BiosensorsSection
                        isEmpty={monitoredNames.length === 0}
                        action={
                            canChangeDevices &&
                            addableNames.length > 0 && (
                                <AddBiosensorButton
                                    names={biosensorNames}
                                    addableNames={addableNames}
                                    counts={deviceCounts}
                                    onAdd={addDevice}
                                    onRemove={removeLastDeviceNamed}
                                />
                            )
                        }
                        emptyMessage={
                            isChoosingRecording
                                ? chooseRecordingMessage
                                : undefined
                        }
                        onEmptyClick={
                            isChoosingRecording
                                ? () => recordingPicker.current?.open()
                                : undefined
                        }
                    >
                        <StreamMonitorComponent
                            key={numMonitorResets}
                            downsampling={downsampling}
                            deviceStatusPort={8764}
                            deviceNames={monitoredNames}
                            recording={playing?.recording}
                            playbackSpeed={playbackSpeed}
                            playbackSeek={playing?.seek}
                            isPlaybackPaused={isPositionHeld || isPaused}
                            isPlaybackLooping={isLooping}
                            onPlaybackEnd={markPlaybackEnded}
                            onPlaybackProgress={showPlaybackProgress}
                            onPlaybackSeek={seek}
                            streamOptions={streamOptions}
                            windowSecondsByDevice={windowSecondsByDevice}
                            isBeforeConnect={!isLocked}
                            onBegin={
                                ((isLocked && !isPlaying) || isEnding) &&
                                isCheckingSensors
                                    ? () => setIsCheckingSensors(false)
                                    : undefined
                            }
                            isConnecting={session === 'connecting'}
                            isEnding={isEnding}
                            isRecording={isRecordEnabled}
                            xdfHeader={headerOf(xdfHeaderInfo)}
                            identifiers={identifiers}
                            reportedIdentifiers={reportedIdentifiers}
                            onIdentifierReported={rememberReportedIdentifier}
                            rememberedIdentifiers={rememberedIdentifiers}
                            scannedIdentifiers={scannedIdentifiers}
                            takenIdentifiers={takenIdentifiers}
                            scanningDeviceNames={scanningDeviceNames}
                            onForgetIdentifier={
                                isLocked ? undefined : forgetIdentifier
                            }
                            onIdentifierChange={
                                isLocked ? undefined : setIdentifierValue
                            }
                            nicknames={nicknames}
                            onNicknameChange={
                                isLocked ? undefined : setNickname
                            }
                            disabledStreams={
                                isLive ? disabledStreams : undefined
                            }
                            onDisabledStreamsChange={
                                canChangeDevices
                                    ? setDisabledStreams
                                    : undefined
                            }
                            exgTypes={exgTypes}
                            onExgTypeChange={
                                canChangeDevices ? setExgType : undefined
                            }
                            onRemoveDevice={
                                canChangeDevices ? removeDevice : undefined
                            }
                        />
                    </BiosensorsSection>
                    {isLive && (chosenProtocolFile || isEditingProtocol) && (
                        <ProtocolPhases
                            phases={phases}
                            isLocked={!isEditingProtocol}
                            emptyScheduleNote={emptyScheduleNoteFor(
                                isEditingProtocol,
                                isLocked
                            )}
                            voice={voice}
                            onChange={setPhases}
                            onVoiceChange={setVoice}
                        />
                    )}
                </ProtocolForm>
            </div>
        </>
    )
}

export default SessionView

function emptyScheduleNoteFor(isEditingProtocol: boolean, isLocked: boolean) {
    if (isEditingProtocol) {
        return undefined
    }

    return isLocked
        ? 'No phases, so the session runs until you stop it.'
        : 'No phases, so the session runs until you stop it. Click Edit protocol to add some.'
}

interface ControlGroupProps {
    isOnOwnLine: boolean
    children: React.ReactNode
}

const ControlGroup: React.FC<ControlGroupProps> = ({
    isOnOwnLine,
    children,
}) => (
    <span
        className={[
            'connect-devices__group',
            isOnOwnLine && 'connect-devices__group--own-line',
        ]
            .filter(Boolean)
            .join(' ')}
    >
        {children}
    </span>
)

type SessionMode = 'live' | 'playback'

type SessionState = 'unlocked' | 'connecting' | 'locked' | 'playing'

interface StartAttempt {
    isCancelled: boolean
}

interface PlayingRecording {
    fileName: string
    recording: Recording
    devicesChosenBefore: SelectedDevice[]
    hasEnded: boolean
    seek?: PlaybackSeek
    progress?: PlaybackProgress
}

function protocolEditedFrom(edited: EditedProtocol): Protocol {
    const name = edited.name.trim()

    return {
        ...edited,
        name,
        recordDirectory: withoutDefault(
            edited.recordDirectory,
            recordDirectoryFor({ name, devices: [] })
        ),
        recordFileStub: withoutDefault(
            edited.recordFileStub,
            defaultRecordName
        ),
    }
}

type EditedProtocol = Required<Protocol>

function withoutDefault(value: string, defaultValue: string) {
    return value === defaultValue ? '' : value
}

function withSavedProtocol(files: ProtocolFile[], saved: ProtocolFile) {
    const isAlreadyListed = files.some(
        ({ fileName }) => fileName === saved.fileName
    )

    return isAlreadyListed
        ? files.map((file) => (file.fileName === saved.fileName ? saved : file))
        : [...files, saved]
}

function sessionButtonLabelFor(session: SessionState, deviceNames: string[]) {
    return session === 'connecting' && deviceNames.includes(anyMuseName)
        ? 'Detecting Muse model…'
        : sessionButtonLabels[session]
}

export function rememberedRecordDirectory() {
    return (
        localStorage.getItem(recordDirectoryStorageKey) ??
        defaultRecordDirectory
    )
}

function recordPathFor(directory: string, name: string, startedAt: Date) {
    const folder =
        directory.trim().replace(/\/+$/, '') || defaultRecordDirectory
    const prefix = withoutIllegalFileNameCharacters(name) || defaultRecordName

    return `${folder}/${prefix}${recordFileSuffixFor(startedAt)}`
}

function withoutIllegalFileNameCharacters(name: string) {
    return name.trim().replace(/[\\/:*?"<>|]/g, '-')
}

function nameOfDevicesWithoutOwnIdentifier(requests: DeviceRequest[]) {
    const seen = new Set<string>()

    for (const { deviceName, identifier } of requests) {
        const family = familyOf(deviceName)
        const isRepeated =
            requests.filter((other) => familyOf(other.deviceName) === family)
                .length > 1
        const own = `${family}/${identifier}`

        if (isRepeated && (!identifier || seen.has(own))) {
            return deviceName
        }

        seen.add(own)
    }

    return undefined
}

type OrchestratorReply = Partial<RunningSession> & {
    directory?: string
    savedRecordPath?: string
    report?: RecordingReport
    warning?: string
}

type StopReply = Pick<OrchestratorReply, 'savedRecordPath' | 'report'> & {
    error?: string
}

interface RunningSession {
    devices: DeviceRequest[]
    xdfRecordPath?: string
    xdfHeaderInfo?: XdfHeaderInfo
}

type XdfHeaderInfo = Record<string, string>

function headerOf(info?: XdfHeaderInfo) {
    return (
        info && Object.entries(info).map(([name, value]) => ({ name, value }))
    )
}

// Test doubles

export let StreamMonitorComponent = StreamMonitor

export function setStreamMonitorComponent(component: typeof StreamMonitor) {
    StreamMonitorComponent = component
}

export {
    everySecond,
    now,
    setEverySecond,
    setNow,
} from '../components/RecordPathFields'
