import React, { useEffect, useState } from 'react'

import createZip from '../../functions/createZip'
import { downloadFile } from '../../functions/downloadFile'
import { Problem, RecordingReport } from '../../functions/reportOnRecording'
import sendToOrchestrator, {
    orchestratorUnreachableMessage,
} from '../../functions/sendToOrchestrator'
import DeviceCount from '../components/DeviceCount'
import PlaybackIcon from '../components/PlaybackIcon'
import {
    defaultRecordName,
    now,
    timestampFor,
} from '../components/RecordPathFields'
import { rememberedRecordDirectory } from './SessionView'

const FilesView: React.FC<FilesViewProps> = ({ onPlay }) => {
    const [recordings, setRecordings] = useState<ListedRecording[]>()
    const [listing, setListing] = useState<Listing>({ isArchived: false })
    const { isArchived } = listing
    const [error, setError] = useState<string>()
    const [opening, setOpening] = useState<ListedRecording>()
    const [isEmptyHidden, setIsEmptyHidden] = useState(false)
    const [sorting, setSorting] = useState<Sorting>({
        columnName: 'Recorded',
        isDescending: true,
    })
    const [selectedKeys, setSelectedKeys] = useState<string[]>([])
    const [downloadProgress, setDownloadProgress] = useState<string>()
    const [isMoving, setIsMoving] = useState(false)

    useEffect(() => {
        let isCurrent = true

        const show = (error?: string, listed?: ListedRecording[]) => {
            if (isCurrent) {
                setError(error)
                setRecordings(listed)
            }
        }

        sendToOrchestrator<{ recordings?: ListedRecording[] }>(
            {
                command: listing.isArchived
                    ? 'listArchivedRecordings'
                    : 'listRecordings',
                directory: rememberedRecordDirectory(),
            },
            {
                onReply: ({ error, recordings = [] }) =>
                    error ? show(error) : show(listing.errorToKeep, recordings),
                onUnreachable: () => show(orchestratorUnreachableMessage),
            }
        )

        return () => {
            isCurrent = false
        }
    }, [listing])

    const switchArchived = () => {
        setError(undefined)
        setRecordings(undefined)
        setSelectedKeys([])
        setListing({ isArchived: !isArchived })
    }

    const moveSelected = (command: MoveCommand) => {
        const finishMoving = (error?: string) => {
            setIsMoving(false)
            setSelectedKeys([])
            setListing({ isArchived, errorToKeep: error })
        }

        setError(undefined)
        setIsMoving(true)

        sendToOrchestrator<object>(
            {
                command,
                recordings: selected.map(({ folder, fileName }) => ({
                    folder,
                    fileName,
                })),
            },
            {
                onReply: ({ error }) => finishMoving(error),
                onUnreachable: () => {
                    setIsMoving(false)
                    setError(orchestratorUnreachableMessage)
                },
            }
        )
    }

    const openRecording = async (recording: ListedRecording) => {
        setError(undefined)
        setOpening(recording)

        try {
            onPlay(await fileOf(recording))
        } catch (err) {
            setError((err as Error).message)
        }

        setOpening(undefined)
    }

    const openFolder = (folder: string) => {
        setError(undefined)

        sendToOrchestrator<object>(
            { command: 'openRecordingFolder', folder },
            {
                onReply: ({ error }) => error && setError(error),
                onUnreachable: () => setError(orchestratorUnreachableMessage),
            }
        )
    }

    const downloadSelected = async () => {
        const failures: string[] = []
        const zip = selected.length > 1 ? createZip() : undefined
        setError(undefined)

        for (const [index, recording] of selected.entries()) {
            setDownloadProgress(
                `Downloading ${index + 1} of ${selected.length}…`
            )

            try {
                const contents = await contentsOf(recording)

                if (zip) {
                    zip.add(recording.fileName, contents)
                } else {
                    downloadFile(new File([contents], recording.fileName))
                }
            } catch (err) {
                failures.push((err as Error).message)
            }
        }

        if (zip && failures.length < selected.length) {
            downloadFile(zip.finish(`recordings_${timestampFor(now())}.zip`))
        }

        setDownloadProgress(undefined)

        if (failures.length > 0) {
            setError(
                `${failures.length} of ${selected.length} could not be downloaded. ${failures[0]}`
            )
        }
    }

    const sortBy = ({ name, startsDescending = false }: Column) =>
        setSorting((previous) => ({
            columnName: name,
            isDescending:
                previous.columnName === name
                    ? !previous.isDescending
                    : startsDescending,
        }))

    const shown = (recordings ?? [])
        .filter((recording) => !isEmptyHidden || !isEmpty(recording))
        .sort(newestFirst)
        .sort(orderBy(sorting))
    const selectable = shown.filter(({ isBeingRecorded }) => !isBeingRecorded)
    const selectableEmpty = (recordings ?? []).filter(
        (recording) => isEmpty(recording) && !recording.isBeingRecorded
    )
    const selected = selectable.filter((recording) =>
        selectedKeys.includes(keyOf(recording))
    )
    const areAllSelected =
        selectable.length > 0 && selected.length === selectable.length

    const areAllEmptySelected = selectableEmpty.every((recording) =>
        selected.includes(recording)
    )

    const selectOnlyEmpty = () => {
        setIsEmptyHidden(false)
        setSelectedKeys(selectableEmpty.map(keyOf))
    }

    const deselectEmpty = () => {
        const emptyKeys = selectableEmpty.map(keyOf)
        setSelectedKeys((previous) =>
            previous.filter((key) => !emptyKeys.includes(key))
        )
    }

    const toggleSelected = (key: string) =>
        setSelectedKeys((previous) =>
            previous.includes(key)
                ? previous.filter((other) => other !== key)
                : [...previous, key]
        )

    return (
        <section className="files card" aria-label="Recordings">
            <header className="files__header">
                <h3 className="models__heading">
                    {isArchived ? 'Archived recordings' : 'Recordings'}
                </h3>
                {recordings && recordings.length > 0 && (
                    <>
                        <span className="files__summary">
                            {summaryOf(recordings)}
                        </span>
                        {selected.length > 0 && (
                            <SelectionActions
                                numSelected={selected.length}
                                downloadProgress={downloadProgress}
                                isBusy={
                                    isMoving || downloadProgress !== undefined
                                }
                                onDownload={() => void downloadSelected()}
                                isArchived={isArchived}
                                onArchive={() =>
                                    moveSelected('archiveRecordings')
                                }
                                onRestore={() =>
                                    moveSelected('restoreRecordings')
                                }
                                onDelete={() =>
                                    moveSelected('deleteRecordings')
                                }
                            />
                        )}
                    </>
                )}
                <div className="files__options">
                    {selectableEmpty.length > 0 && (
                        <label className="files__option">
                            <input
                                type="checkbox"
                                checked={areAllEmptySelected}
                                onChange={
                                    areAllEmptySelected
                                        ? deselectEmpty
                                        : selectOnlyEmpty
                                }
                            />
                            Select empty
                        </label>
                    )}
                    {recordings?.some(isEmpty) && (
                        <label className="files__option">
                            <input
                                type="checkbox"
                                checked={isEmptyHidden}
                                onChange={({ target }) =>
                                    setIsEmptyHidden(target.checked)
                                }
                            />
                            Hide empty
                        </label>
                    )}
                    <label className="files__option">
                        <input
                            type="checkbox"
                            checked={isArchived}
                            disabled={isMoving}
                            onChange={switchArchived}
                        />
                        Show archived
                    </label>
                </div>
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
                <p className="models__empty">
                    {isArchived
                        ? 'No archived recordings.'
                        : 'No recordings yet.'}
                </p>
            ) : (
                <div className="files__scroller">
                    <table className="files__table">
                        <thead>
                            <tr>
                                <th scope="col">
                                    <input
                                        type="checkbox"
                                        aria-label="Select all"
                                        title="Select all"
                                        checked={areAllSelected}
                                        onChange={() =>
                                            setSelectedKeys(
                                                areAllSelected
                                                    ? []
                                                    : selectable.map(keyOf)
                                            )
                                        }
                                    />
                                </th>
                                {columns.map((column) => (
                                    <SortableHeader
                                        key={column.name}
                                        name={column.name}
                                        direction={
                                            sorting.columnName === column.name
                                                ? directionOf(sorting)
                                                : undefined
                                        }
                                        onSort={() => sortBy(column)}
                                    />
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((recording) => (
                                <RecordingRow
                                    key={keyOf(recording)}
                                    {...recording}
                                    isSelected={selected.includes(recording)}
                                    onToggleSelected={() =>
                                        toggleSelected(keyOf(recording))
                                    }
                                    isOpening={recording === opening}
                                    onOpen={() => void openRecording(recording)}
                                    onOpenFolder={() =>
                                        openFolder(recording.folder)
                                    }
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

const columns: Column[] = [
    { name: 'Name', valueOf: ({ fileName }) => nameOf(fileName) },
    { name: 'Recorded', valueOf: recordedAtMs, startsDescending: true },
    {
        name: 'Length',
        valueOf: ({ report }) => secondsIn(report?.length),
        startsDescending: true,
    },
    {
        name: 'Size',
        valueOf: ({ sizeBytes }) => sizeBytes,
        startsDescending: true,
    },
    {
        name: 'Devices',
        valueOf: ({ report }) => report?.deviceNames.length ?? 0,
        startsDescending: true,
    },
    { name: 'Folder', valueOf: ({ folder }) => folder },
    {
        name: 'Problems',
        valueOf: ({ report }) => report?.problems.length ?? 0,
        startsDescending: true,
    },
]

const SortableHeader: React.FC<SortableHeaderProps> = ({
    name,
    direction,
    onSort,
}) => (
    <th scope="col" aria-sort={direction}>
        <button type="button" className="files__sort" onClick={onSort}>
            {name}
            <svg width={8} height={12} viewBox="0 0 8 12" aria-hidden="true">
                <path className="files__sort-up" d="M4 1l3 4H1z" />
                <path className="files__sort-down" d="M4 11L1 7h6z" />
            </svg>
        </button>
    </th>
)

const RecordingRow: React.FC<RecordingRowProps> = (props) => {
    const {
        isSelected,
        onToggleSelected,
        isOpening,
        onOpen,
        onOpenFolder,
        ...recording
    } = props
    const { fileName, folder, sizeBytes, isBeingRecorded, report } = recording
    const { length, deviceNames = [], problems = [], notes = [] } = report ?? {}

    const [isOpen, setIsOpen] = useState(false)

    return (
        <>
            <tr className="files__recording">
                <td>
                    <input
                        type="checkbox"
                        aria-label={`Select ${fileName}`}
                        checked={isSelected}
                        disabled={isBeingRecorded}
                        onChange={onToggleSelected}
                    />
                </td>
                <td title={fileName}>
                    {isPlayable(recording) ? (
                        <button
                            type="button"
                            className={`${nameClassFor(fileName)} files__play`}
                            aria-label={`Play ${nameOf(fileName)}`}
                            title="Open in Playback"
                            disabled={isOpening}
                            onClick={onOpen}
                        >
                            <PlaybackIcon />
                            <span className="files__name-text">
                                {isOpening ? 'Opening…' : nameOf(fileName)}
                            </span>
                        </button>
                    ) : (
                        <div className={nameClassFor(fileName)}>
                            {nameOf(fileName)}
                        </div>
                    )}
                </td>
                <td className="files__fixed">
                    {new Date(recordedAtMs(recording)).toLocaleString(
                        undefined,
                        { dateStyle: 'medium', timeStyle: 'short' }
                    )}
                </td>
                <td className="files__fixed">{length}</td>
                <td className="files__fixed">{sizeText(sizeBytes)}</td>
                <td>
                    <DeviceCount deviceNames={deviceNames} />
                </td>
                <td className="files__folder">
                    <button
                        type="button"
                        className="files__open-folder"
                        aria-label={`Open folder ${folder}`}
                        title={`Open ${folder}`}
                        onClick={onOpenFolder}
                    >
                        {folder.replace(/^~[\\/]Personomic[\\/]/, '')}
                    </button>
                </td>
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
                    <td colSpan={columns.length + 1}>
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

const SelectionActions: React.FC<SelectionActionsProps> = ({
    numSelected,
    downloadProgress,
    isBusy,
    onDownload,
    isArchived,
    onArchive,
    onRestore,
    onDelete,
}) => {
    const [isConfirming, setIsConfirming] = useState(false)

    return (
        <span className="files__actions">
            {isConfirming ? (
                <>
                    <span>
                        Move {numSelected}{' '}
                        {numSelected === 1 ? 'recording' : 'recordings'} to the
                        Trash?
                    </span>
                    <button
                        type="button"
                        className="connect-devices__browse files__confirm"
                        disabled={isBusy}
                        onClick={onDelete}
                    >
                        Delete
                    </button>
                    <button
                        type="button"
                        className="connect-devices__browse"
                        disabled={isBusy}
                        onClick={() => setIsConfirming(false)}
                    >
                        Cancel
                    </button>
                </>
            ) : (
                <>
                    <span role="status">
                        {downloadProgress ?? `${numSelected} selected`}
                    </span>
                    <button
                        type="button"
                        className="connect-devices__browse"
                        disabled={isBusy}
                        onClick={onDownload}
                    >
                        Download
                    </button>
                    {isArchived ? (
                        <button
                            type="button"
                            className="connect-devices__browse"
                            title="Move back out of the Archive folder"
                            disabled={isBusy}
                            onClick={onRestore}
                        >
                            Restore
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="connect-devices__browse"
                            title="Move to an Archive folder beside each recording"
                            disabled={isBusy}
                            onClick={onArchive}
                        >
                            Archive
                        </button>
                    )}
                    <button
                        type="button"
                        className="connect-devices__browse"
                        disabled={isBusy}
                        onClick={() => setIsConfirming(true)}
                    >
                        Delete
                    </button>
                </>
            )}
        </span>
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

async function fileOf(recording: ListedRecording) {
    return new File([await contentsOf(recording)], recording.fileName)
}

function contentsOf({ folder, fileName }: ListedRecording) {
    return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) =>
        sendToOrchestrator<{ contents?: string }>(
            { command: 'readRecording', folder, fileName },
            {
                onReply: ({ error, contents = '' }) =>
                    error
                        ? reject(new Error(error))
                        : resolve(bytesFrom(contents)),
                onUnreachable: () =>
                    reject(new Error(orchestratorUnreachableMessage)),
            }
        )
    )
}

function newestFirst(a: ListedRecording, b: ListedRecording) {
    return recordedAtMs(b) - recordedAtMs(a)
}

function orderBy({ columnName, isDescending }: Sorting) {
    const { valueOf } = columns.find(({ name }) => name === columnName)!
    const sign = isDescending ? -1 : 1

    return (a: ListedRecording, b: ListedRecording) =>
        sign * compared(valueOf(a), valueOf(b))
}

function compared(a: string | number, b: string | number) {
    return typeof a === 'number' && typeof b === 'number'
        ? a - b
        : String(a).localeCompare(String(b))
}

function directionOf({ isDescending }: Sorting) {
    return isDescending ? 'descending' : 'ascending'
}

function secondsIn(length = '0:00') {
    const [minutes, seconds] = length.split(':').map(Number)
    return minutes * 60 + seconds
}

function keyOf({ folder, fileName }: ListedRecording) {
    return `${folder}/${fileName}`
}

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

function nameClassFor(fileName: string) {
    return nameOf(fileName) === defaultRecordName
        ? 'files__name files__name--default'
        : 'files__name'
}

function sizeText(numBytes: number) {
    return numBytes < 1_000_000
        ? `${Math.ceil(numBytes / 1000)} KB`
        : `${(numBytes / 1_000_000).toFixed(1)} MB`
}

export interface FilesViewProps {
    onPlay: (recording: File) => void
}

interface Column {
    name: string
    valueOf: (recording: ListedRecording) => string | number
    startsDescending?: boolean
}

interface Sorting {
    columnName: string
    isDescending: boolean
}

interface SortableHeaderProps {
    name: string
    direction?: 'ascending' | 'descending'
    onSort: () => void
}

interface Listing {
    isArchived: boolean
    errorToKeep?: string
}

type MoveCommand =
    'archiveRecordings' | 'restoreRecordings' | 'deleteRecordings'

interface SelectionActionsProps {
    numSelected: number
    downloadProgress?: string
    isBusy: boolean
    onDownload: () => void
    isArchived: boolean
    onArchive: () => void
    onRestore: () => void
    onDelete: () => void
}

interface RecordingRowProps extends ListedRecording {
    isSelected: boolean
    onToggleSelected: () => void
    isOpening: boolean
    onOpen: () => void
    onOpenFolder: () => void
}

export interface ListedRecording {
    fileName: string
    folder: string
    sizeBytes: number
    modifiedAtMs: number
    isBeingRecorded?: boolean
    report?: RecordingReport
}
