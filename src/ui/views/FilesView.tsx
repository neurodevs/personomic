import React, { useEffect, useState } from 'react'

import displayNameOf from '../../functions/displayNameOf'
import { Problem, RecordingReport } from '../../functions/reportOnRecording'
import sendToOrchestrator, {
    orchestratorUnreachableMessage,
} from '../../functions/sendToOrchestrator'
import { rememberedRecordDirectory } from './SessionView'

const FilesView: React.FC<FilesViewProps> = ({ onPlay }) => {
    const [recordings, setRecordings] = useState<ListedRecording[]>()
    const [error, setError] = useState<string>()
    const [opening, setOpening] = useState<ListedRecording>()
    const [isEmptyHidden, setIsEmptyHidden] = useState(false)

    useEffect(() => {
        sendToOrchestrator<{ recordings?: ListedRecording[] }>(
            {
                command: 'listRecordings',
                directory: rememberedRecordDirectory(),
            },
            {
                onReply: ({ error, recordings = [] }) => {
                    setError(error)
                    setRecordings(error ? undefined : recordings)
                },
                onUnreachable: () => setError(orchestratorUnreachableMessage),
            }
        )
    }, [])

    const openRecording = (recording: ListedRecording) => {
        const { folder, fileName } = recording

        const stopOpening = (error?: string) => {
            setError(error)
            setOpening(undefined)
        }

        setError(undefined)
        setOpening(recording)

        sendToOrchestrator<{ contents?: string }>(
            { command: 'readRecording', folder, fileName },
            {
                onReply: ({ error, contents }) => {
                    stopOpening(error)

                    if (contents !== undefined) {
                        onPlay(new File([bytesFrom(contents)], fileName))
                    }
                },
                onUnreachable: () =>
                    stopOpening(orchestratorUnreachableMessage),
            }
        )
    }

    const shown = (recordings ?? [])
        .filter((recording) => !isEmptyHidden || !isEmpty(recording))
        .sort((a, b) => recordedAtMs(b) - recordedAtMs(a))

    return (
        <section className="files card" aria-label="Recordings">
            <header className="files__header">
                <h3 className="models__heading">Recordings</h3>
                {recordings && recordings.length > 0 && (
                    <>
                        <span className="files__summary">
                            {summaryOf(recordings)}
                        </span>
                        <label className="files__hide-empty">
                            <input
                                type="checkbox"
                                checked={isEmptyHidden}
                                onChange={({ target }) =>
                                    setIsEmptyHidden(target.checked)
                                }
                            />
                            Hide empty
                        </label>
                    </>
                )}
            </header>
            {error && (
                <p className="models__error" role="alert">
                    {error}
                </p>
            )}
            {!recordings ? (
                !error && (
                    <p className="models__empty" role="status">
                        Checking recordings…
                    </p>
                )
            ) : recordings.length === 0 ? (
                <p className="models__empty">No recordings yet.</p>
            ) : (
                <div className="files__scroller">
                    <table className="files__table">
                        <thead>
                            <tr>
                                {columnNames.map((name) => (
                                    <th key={name} scope="col">
                                        {name}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((recording) => (
                                <RecordingRow
                                    key={`${recording.folder}/${recording.fileName}`}
                                    {...recording}
                                    isOpening={recording === opening}
                                    onOpen={() => openRecording(recording)}
                                />
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    )
}

export default FilesView

const columnNames = [
    'Name',
    'Recorded',
    'Length',
    'Devices',
    'Size',
    'Problems',
]

const RecordingRow: React.FC<RecordingRowProps> = (props) => {
    const { isOpening, onOpen, ...recording } = props
    const { fileName, folder, sizeBytes, isBeingRecorded, report } = recording
    const { length, deviceNames = [], problems = [], notes = [] } = report ?? {}

    const [isOpen, setIsOpen] = useState(false)

    return (
        <>
            <tr className="files__recording">
                <td title={`${folder}/${fileName}`}>
                    {isPlayable(recording) ? (
                        <button
                            type="button"
                            className="files__name files__play"
                            aria-label={`Play ${nameOf(fileName)}`}
                            title="Play this recording"
                            disabled={isOpening}
                            onClick={onOpen}
                        >
                            {isOpening ? 'Opening…' : nameOf(fileName)}
                        </button>
                    ) : (
                        <div className="files__name">{nameOf(fileName)}</div>
                    )}
                    <div className="files__folder">{folder}</div>
                </td>
                <td className="files__fixed">
                    {new Date(recordedAtMs(recording)).toLocaleString(
                        undefined,
                        { dateStyle: 'medium', timeStyle: 'short' }
                    )}
                </td>
                <td className="files__fixed">{length}</td>
                <td>{countedNames(deviceNames.map(displayNameOf))}</td>
                <td className="files__fixed">{sizeText(sizeBytes)}</td>
                <td>
                    {isBeingRecorded ? (
                        'Recording now'
                    ) : !report ? (
                        'Could not be checked'
                    ) : problems.length + notes.length === 0 ? (
                        <span className="files__fine">No problems</span>
                    ) : (
                        <button
                            type="button"
                            className="files__flags"
                            aria-expanded={isOpen}
                            title={isOpen ? 'Hide details' : 'Show details'}
                            onClick={() => setIsOpen(!isOpen)}
                        >
                            <Flags problems={problems} />
                        </button>
                    )}
                </td>
            </tr>
            {isOpen && (
                <tr className="files__details">
                    <td colSpan={columnNames.length}>
                        {problems.map(({ detail }) => (
                            <p key={detail}>{detail}</p>
                        ))}
                        {notes.map((note) => (
                            <p key={note} className="files__note">
                                {note}
                            </p>
                        ))}
                    </td>
                </tr>
            )}
        </>
    )
}

const Flags: React.FC<{ problems: Problem[] }> = ({ problems }) =>
    problems.length === 0 ? (
        <span className="files__fine">No problems, see note</span>
    ) : (
        problems.map(({ flag }) => (
            <span key={flag} className="files__flag">
                <FlagIcon />
                {flag}
            </span>
        ))
    )

const FlagIcon: React.FC = () => (
    <svg width={11} height={11} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 2v20" stroke="currentColor" strokeWidth="3" />
        <path d="M5 3h15l-4 5.5 4 5.5H5z" fill="currentColor" />
    </svg>
)

function isPlayable(recording: ListedRecording) {
    return (
        !recording.isBeingRecorded &&
        recording.report !== undefined &&
        !isEmpty(recording)
    )
}

function bytesFrom(base64: string) {
    return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))
}

function isEmpty({ report }: ListedRecording) {
    return report?.problems.some(({ flag }) => flag === 'Empty') ?? false
}

function summaryOf(recordings: ListedRecording[]) {
    const numEmpty = recordings.filter(isEmpty).length
    const numWithProblems = recordings.filter(
        ({ report }) => report && report.problems.length > 0
    ).length

    return [
        `${recordings.length} recording${recordings.length === 1 ? '' : 's'}`,
        `${numWithProblems - numEmpty} with problems`,
        `${numEmpty} empty`,
    ].join(', ')
}

const startInFileName = /_(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)-(\d\d)\.xdf$/

function recordedAtMs({ fileName, modifiedAtMs }: ListedRecording) {
    const start = fileName.match(startInFileName)?.slice(1).map(Number)

    if (!start) {
        return modifiedAtMs
    }

    const [year, month, day, hours, minutes, seconds] = start

    return new Date(year, month - 1, day, hours, minutes, seconds).getTime()
}

function nameOf(fileName: string) {
    return fileName.replace(startInFileName, '').replace(/\.xdf$/, '')
}

function countedNames(names: string[]) {
    return [...new Set(names)]
        .map((name) => {
            const count = names.filter((other) => other === name).length
            return count > 1 ? `${name} ×${count}` : name
        })
        .join(', ')
}

function sizeText(numBytes: number) {
    return numBytes < 1_000_000
        ? `${Math.ceil(numBytes / 1000)} KB`
        : `${(numBytes / 1_000_000).toFixed(1)} MB`
}

export interface FilesViewProps {
    onPlay: (recording: File) => void
}

interface RecordingRowProps extends ListedRecording {
    isOpening: boolean
    onOpen: () => void
}

export interface ListedRecording {
    fileName: string
    folder: string
    sizeBytes: number
    modifiedAtMs: number
    isBeingRecorded?: boolean
    report?: RecordingReport
}
