// Checks recordings on a thread of its own, since reading large files on the
// orchestrator's thread would hold up samples during a session.
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { parentPort } from 'node:worker_threads'

import reportOnRecording from '../src/functions/reportOnRecording.ts'
import { ARCHIVE_FOLDER } from './archiveFolder.mjs'

const checkedByPath = new Map()

parentPort.on('message', async ({ id, folders, unfinishedPath }) => {
    try {
        parentPort.postMessage({
            id,
            recordings: await listRecordings(folders, unfinishedPath),
        })
    } catch (err) {
        parentPort.postMessage({ id, error: err.message })
    }
})

async function listRecordings(folders, unfinishedPath) {
    const found = await Promise.all(folders.map(xdfPathsIn))
    const recordings = []

    for (const filePath of new Set(found.flat())) {
        try {
            recordings.push(await recordingAt(filePath, unfinishedPath))
        } catch (err) {
            console.error(`Skipping recording ${filePath}: ${err.message}`)
        }
    }

    return recordings
}

async function xdfPathsIn({ directory, isSearchedDeeply }) {
    let entries

    try {
        entries = await readdir(directory, { withFileTypes: true })
    } catch (err) {
        if (err.code !== 'ENOENT') {
            console.error(`Skipping folder ${directory}: ${err.message}`)
        }
        return []
    }

    const paths = await Promise.all(
        entries.map(async (entry) => {
            const entryPath = path.join(directory, entry.name)

            if (entry.isFile() && entry.name.endsWith('.xdf')) {
                return [entryPath]
            }

            return isSearchedDeeply &&
                entry.isDirectory() &&
                entry.name !== ARCHIVE_FOLDER &&
                !entry.name.startsWith('.')
                ? await xdfPathsIn({ directory: entryPath, isSearchedDeeply })
                : []
        })
    )

    return paths.flat()
}

async function recordingAt(filePath, unfinishedPath) {
    const { size, mtimeMs } = await stat(filePath)
    const listed = { filePath, sizeBytes: size, modifiedAtMs: mtimeMs }

    if (filePath === unfinishedPath) {
        return { ...listed, isBeingRecorded: true }
    }

    const checked = checkedByPath.get(filePath)

    if (checked?.size === size && checked.mtimeMs === mtimeMs) {
        return { ...listed, report: checked.report }
    }

    const report = await reportAt(filePath)
    checkedByPath.set(filePath, { size, mtimeMs, report })

    return { ...listed, report }
}

async function reportAt(filePath) {
    try {
        return reportOnRecording(await readFile(filePath))
    } catch (err) {
        console.error(`Could not check ${filePath}: ${err.message}`)
        return undefined
    }
}
