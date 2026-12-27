import React, { useEffect, useRef, useState } from 'react'

import { RemoveIcon } from './DevicePanel'
import { everySecond } from './RecordPathFields'
import { clock } from './StreamMonitor'

const SavedRecording: React.FC<SavedRecordingProps> = ({
    path,
    isShown,
    onReveal,
    onHide,
    onDelete,
}) => {
    const [msLeft, setMsLeft] = useState(shownMs)
    const [isKept, setIsKept] = useState(false)

    const onHideRef = useRef(onHide)
    onHideRef.current = onHide

    useEffect(() => {
        if (isKept) {
            return undefined
        }

        const hidesAtMs = clock() + shownMs

        return everySecond(() => {
            const msLeft = hidesAtMs - clock()

            if (msLeft > 0) {
                setMsLeft(msLeft)
            } else {
                onHideRef.current()
            }
        })
    }, [isKept])

    if (!isShown) {
        return null
    }

    return (
        <span className="saved-recording">
            <span className="connect-devices__recording" role="status">
                Saved to{' '}
                <button
                    type="button"
                    className="connect-devices__recording-path"
                    title="Show in Finder"
                    onClick={onReveal}
                >
                    {path}
                </button>
            </span>
            {!isKept && (
                <>
                    <span className="saved-recording__countdown">
                        hides in {Math.ceil(msLeft / 1000)}s
                    </span>
                    <button
                        type="button"
                        className="connect-devices__browse"
                        title="Keep showing this path"
                        onClick={() => setIsKept(true)}
                    >
                        Keep
                    </button>
                    <button
                        type="button"
                        className="connect-devices__browse"
                        title="Delete this recording (can be restored)"
                        onClick={onDelete}
                    >
                        Delete
                    </button>
                </>
            )}
            <button
                type="button"
                className="stream-monitor__device-remove"
                aria-label="Hide saved path"
                title="Hide saved path"
                onClick={onHide}
            >
                <RemoveIcon />
            </button>
        </span>
    )
}

export default SavedRecording

const shownMs = 30_000

export interface SavedRecordingProps {
    path: string
    isShown: boolean
    onReveal: () => void
    onHide: () => void
    onDelete: () => void
}
