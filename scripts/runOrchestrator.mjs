#!/usr/bin/env node

import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import {
    mkdir,
    open,
    readdir,
    readFile,
    rename,
    unlink,
    writeFile,
} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { Worker } from 'node:worker_threads'

import { LibndxAdapter } from '@neurodevs/ndx-native'
import {
    BiosensorStreamingOrchestrator,
    detectMuseModel,
} from '@neurodevs/node-biosensors'
import trash from 'trash'
import { WebSocket, WebSocketServer } from 'ws'

import followRecordedStreams from '../src/functions/followRecordedStreams.ts'
import keepAwake from '../src/functions/keepAwake.ts'
import openFolder from '../src/functions/openFolder.ts'
import reportOnRecording from '../src/functions/reportOnRecording.ts'
import { ARCHIVE_FOLDER } from './archiveFolder.mjs'

const COMMAND_PORT = 8763
const DEVICE_STATUS_PORT = 8764
const WEB_SOCKET_PORT_START = 8766
const GATEWAY_STATUS_PORT = WEB_SOCKET_PORT_START - 1
const GATEWAY_STATUS_RETRY_MS = 250
const RECORDING_CHECK_MS = 1000
const NO_DEVICES_STATUS = JSON.stringify({ devices: [] })

const IDENTIFIER_OPTION_BY_DEVICE = {
    'Cognionics Quick-20r': 'serialNumber',
    'Govee Thermohygrometer H5074': 'deviceUuid',
    'Muse S Athena': 'bleUuid',
    'Muse S Gen 2': 'bleUuid',
    'Muse S Gen 1': 'bleUuid',
    'Muse 2': 'bleUuid',
    'Muse 1 Gen 2': 'bleUuid',
    'OpenBCI Cyton': 'serialNumber',
    'Polar H10': 'bleUuid',
    'Polar H9': 'bleUuid',
    'Zephyr BioHarness 3': 'address',
}

const BLE_NAME_PREFIX_BY_DEVICE = {
    'Govee Thermohygrometer H5074': 'Govee_H5074',
    Muse: 'Muse',
    'Muse S Athena': 'Muse',
    'Muse S Gen 2': 'Muse',
    'Muse S Gen 1': 'Muse',
    'Muse 2': 'Muse',
    'Muse 1 Gen 2': 'Muse',
    'Polar H10': 'Polar H10',
    'Polar H9': 'Polar H9',
}

const USB_DEVICES = new Set(['Cognionics Quick-20r', 'OpenBCI Cyton'])

const BLE_SCAN_MS = 5000
const STOP_TIMEOUT_MS = 10000

const MAY_SLEEP_WARNING =
    'This computer may go to sleep during the session. Turn off automatic sleep in its settings.'

const SAY_VOICE_LINE = /^(.+?)\s+[a-z]{2,3}_[A-Za-z0-9]+\s+#/

const LOCAL_HOST_NAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

const PERSONOMIC_DIRECTORY = '~/Personomic'
const PROTOCOLS_DIRECTORY = '~/Personomic/Protocols'
const FLOW_TEMPLATES_DIRECTORY = '~/Personomic/Models'
const UNTITLED_PROTOCOL_FILE_STEM = 'untitled-protocol'
const REMOVED_PROTOCOLS_FOLDER = 'Removed'

const CHOOSE_FOLDER_SCRIPT =
    'tell application (path to frontmost application as text) to POSIX path of (choose folder with prompt "Choose a folder for recordings")'

const APPLESCRIPT_USER_CANCELLED = '-128'
const APPLESCRIPT_NOT_AUTHORIZED = '-1743'

let orchestrator
let sessionRequest
let stayingAwakeForSession
let startCancellation
let lastSavedRecordPath
let unfinishedRecordPath
let recordingsWorker
let numListings = 0
const listedRecordPaths = new Set()
let stopInFlight
let unfinishedStop
let commandInFlight
let directoryChoiceInFlight
let cueSpeech

function specificationFor({
    deviceName,
    identifier,
    nickname,
    disableStreams,
    exgType,
}) {
    const option = IDENTIFIER_OPTION_BY_DEVICE[deviceName]

    return {
        deviceName,
        ...(identifier && option && { [option]: identifier }),
        ...(nickname && { nickname }),
        ...(disableStreams?.length > 0 && { disableStreams }),
        ...(exgType && { exgType }),
    }
}

function describedBy(protocol) {
    if (!protocol) {
        return undefined
    }

    const json = JSON.stringify(protocol)

    return {
        protocol: json,
        'protocol-sha256': createHash('sha256').update(json).digest('hex'),
    }
}

async function withDetectedModel(device) {
    if (device.deviceName !== 'Muse') {
        return device
    }

    console.log(
        `Detecting Muse model${device.identifier ? ` of ${device.identifier}` : ''}`
    )
    return { ...device, deviceName: await detectMuseModel(device.identifier) }
}

async function withDetectedModels(devices) {
    const detected = []

    for (const device of devices) {
        detected.push(await withDetectedModel(device))
    }

    return detected
}

function absolutePathFor(typedPath) {
    return path.resolve(typedPath.replace(/^~(?=$|[\\/])/, os.homedir()))
}

function shownPathFor(absolutePath) {
    const home = os.homedir()

    if (absolutePath === home) {
        return '~'
    }

    return absolutePath.startsWith(`${home}${path.sep}`)
        ? `~${absolutePath.slice(home.length)}`
        : absolutePath
}

async function chooseDirectory() {
    if (process.platform !== 'darwin') {
        throw new Error(
            'Browsing for a folder only works on macOS. Type the path instead.'
        )
    }

    directoryChoiceInFlight ??= showFolderPanel().finally(() => {
        directoryChoiceInFlight = undefined
    })

    return await directoryChoiceInFlight
}

async function showFolderPanel() {
    try {
        const { stdout } = await promisify(execFile)('osascript', [
            '-e',
            CHOOSE_FOLDER_SCRIPT,
        ])
        return stdout.trim().replace(/\/+$/, '') || '/'
    } catch (err) {
        const stderr = err.stderr ?? ''

        if (stderr.includes(APPLESCRIPT_USER_CANCELLED)) {
            return undefined
        }

        if (stderr.includes(APPLESCRIPT_NOT_AUTHORIZED)) {
            throw new Error(
                'macOS blocked the folder dialog. Allow your terminal to control the browser in System Settings › Privacy & Security › Automation, or type the path instead.'
            )
        }

        throw err
    }
}

async function revealRecording() {
    const xdfRecordPath = sessionRequest?.xdfRecordPath ?? lastSavedRecordPath

    if (!xdfRecordPath) {
        throw new Error('Nothing is being recorded right now.')
    }

    if (process.platform !== 'darwin') {
        throw new Error('Showing the recording only works on macOS.')
    }

    const args = existsSync(xdfRecordPath)
        ? ['-R', xdfRecordPath]
        : [path.dirname(xdfRecordPath)]

    await promisify(execFile)('open', args)
}

async function deleteRecording({ savedRecordPath }) {
    const xdfRecordPath = lastSavedRecordPath

    if (!xdfRecordPath || shownPathFor(xdfRecordPath) !== savedRecordPath) {
        throw new Error(
            'Only the last saved recording can be deleted here. Delete older ones in Finder.'
        )
    }

    if (!existsSync(xdfRecordPath)) {
        throw new Error('The recording is no longer there.')
    }

    await trash(xdfRecordPath, { glob: false })
    lastSavedRecordPath = undefined
    console.log(`Moved ${savedRecordPath} to the Trash`)
}

async function listVoices() {
    const { stdout } = await promisify(execFile)('say', ['-v', '?'])
    const names = [
        ...new Set(stdout.split('\n').map(voiceNameIn).filter(Boolean)),
    ]

    return {
        voices: names.map((name) =>
            names.filter(
                (other) => baseVoiceNameOf(other) === baseVoiceNameOf(name)
            ).length === 1
                ? baseVoiceNameOf(name)
                : name
        ),
    }
}

function voiceNameIn(sayVoiceLine) {
    return sayVoiceLine.match(SAY_VOICE_LINE)?.[1]
}

function baseVoiceNameOf(name) {
    return name.replace(/\s*\(.*\)$/, '')
}

function speakCue({ text, voice }) {
    stopCue()

    return new Promise((resolve) => {
        const speech = execFile('say', ['-v', voice, '--', text], (err) => {
            if (cueSpeech === speech) {
                cueSpeech = undefined
            }

            resolve(err && !speech.killed ? { error: err.message } : {})
        })

        cueSpeech = speech
    })
}

function stopCue() {
    cueSpeech?.kill()
    cueSpeech = undefined
}

async function listProtocols() {
    const directory = absolutePathFor(PROTOCOLS_DIRECTORY)
    const protocols = []

    for (const fileName of await jsonFileNamesIn(directory)) {
        try {
            const protocol = JSON.parse(
                await readFile(path.join(directory, fileName), 'utf8')
            )

            if (!isPlainObject(protocol)) {
                throw new Error('It does not hold a protocol.')
            }

            protocols.push({ fileName, protocol })
        } catch (err) {
            console.error(`Skipping protocol ${fileName}: ${err.message}`)
        }
    }

    return { protocols }
}

async function listRecordings({ directory }) {
    return await listRecordingsIn([
        { directory: PERSONOMIC_DIRECTORY, isSearchedDeeply: true },
        { directory },
    ])
}

async function listArchivedRecordings({ directory }) {
    return await listRecordingsIn([
        {
            directory: PERSONOMIC_DIRECTORY,
            isSearchedDeeply: true,
            isOnlyArchived: true,
        },
        { directory: path.join(absolutePathFor(directory), ARCHIVE_FOLDER) },
    ])
}

async function listRecordingsIn(folders) {
    const recordings = await recordingsCheckedByWorker(
        folders.map((folder) => ({
            ...folder,
            directory: absolutePathFor(folder.directory),
        }))
    )

    for (const { filePath } of recordings) {
        listedRecordPaths.add(filePath)
    }

    return {
        recordings: recordings.map(({ filePath, ...recording }) => ({
            ...recording,
            fileName: path.basename(filePath),
            folder: shownPathFor(path.dirname(filePath)),
        })),
    }
}

async function readRecording({ folder, fileName }, origin) {
    throwUnlessOnThisComputer(origin)

    if (orchestrator || startCancellation) {
        throw new Error(
            'Stop the session before playing or downloading recordings.'
        )
    }

    return {
        contents: await readFile(listedPathOf({ folder, fileName }), 'base64'),
    }
}

function listedPathOf({ folder, fileName }) {
    const filePath = path.join(absolutePathFor(folder), fileName)

    if (!listedRecordPaths.has(filePath) || filePath === unfinishedRecordPath) {
        throw new Error(`${fileName} is not a finished recording in the list.`)
    }

    if (!existsSync(filePath)) {
        throw new Error(`${fileName} is no longer there.`)
    }

    return filePath
}

async function openRecordingFolder({ folder }, origin) {
    throwUnlessOnThisComputer(origin)

    const directory = absolutePathFor(folder)
    const isListed = [...listedRecordPaths].some(
        (filePath) => path.dirname(filePath) === directory
    )

    if (!isListed) {
        throw new Error(`${folder} is not a folder in the list.`)
    }

    if (!existsSync(directory)) {
        throw new Error(`${folder} is no longer there.`)
    }

    await openFolder(directory)
    return {}
}

async function archiveRecordings({ recordings }, origin) {
    return await moveEach(recordings, origin, async (filePath) => {
        const archive = path.join(path.dirname(filePath), ARCHIVE_FOLDER)
        await mkdir(archive, { recursive: true })
        await moveInto(archive, filePath)
    })
}

async function restoreRecordings({ recordings }, origin) {
    return await moveEach(recordings, origin, async (filePath) => {
        const archive = path.dirname(filePath)

        if (path.basename(archive) !== ARCHIVE_FOLDER) {
            throw new Error(`${path.basename(filePath)} is not archived.`)
        }

        await moveInto(path.dirname(archive), filePath)
    })
}

async function moveInto(directory, filePath) {
    const stem = path.basename(filePath, '.xdf')
    const fileName = unusedFileNameFor(stem, directory, '.xdf')
    await rename(filePath, path.join(directory, fileName))
}

async function deleteRecordings({ recordings }, origin) {
    return await moveEach(recordings, origin, (filePath) =>
        trash(filePath, { glob: false })
    )
}

async function moveEach(recordings, origin, move) {
    throwUnlessOnThisComputer(origin)
    const failures = []

    for (const recording of recordings) {
        try {
            const filePath = listedPathOf(recording)
            await move(filePath)
            listedRecordPaths.delete(filePath)
        } catch (err) {
            console.error(err)
            failures.push(err.message)
        }
    }

    if (failures.length > 0) {
        throw new Error(
            `${failures.length} of ${recordings.length} could not be moved. ${failures[0]}`
        )
    }

    return {}
}

function throwUnlessOnThisComputer(origin) {
    if (!isPageOnThisComputer(origin)) {
        throw new Error('Recordings can only be used from this computer.')
    }
}

// Any website open in the browser can reach this port, so recordings are kept
// from pages that were not served by this computer.
function isPageOnThisComputer(origin) {
    return (
        origin === undefined ||
        LOCAL_HOST_NAMES.has(URL.parse(origin)?.hostname)
    )
}

function recordingsCheckedByWorker(folders) {
    recordingsWorker ??= createRecordingsWorker()
    const worker = recordingsWorker
    const id = ++numListings

    return new Promise((resolve, reject) => {
        const settle = (finish, value) => {
            worker.off('message', takeReply)
            worker.off('error', fail)
            finish(value)
        }
        const takeReply = (reply) => {
            if (reply.id !== id) {
                return
            }

            if (reply.error) {
                settle(reject, new Error(reply.error))
            } else {
                settle(resolve, reply.recordings)
            }
        }
        const fail = (err) => settle(reject, err)

        worker.on('message', takeReply)
        worker.on('error', fail)
        worker.postMessage({
            id,
            folders,
            unfinishedPath: unfinishedRecordPath,
        })
    })
}

function createRecordingsWorker() {
    const worker = new Worker(
        new URL('./recordingsWorker.mjs', import.meta.url)
    )
    worker.setMaxListeners(0)
    worker.on('error', () => (recordingsWorker = undefined))

    return worker
}

async function listFlowTemplates() {
    const directory = absolutePathFor(FLOW_TEMPLATES_DIRECTORY)
    const templates = []

    for (const fileName of await jsonFileNamesIn(directory)) {
        try {
            const template = JSON.parse(
                await readFile(path.join(directory, fileName), 'utf8')
            )

            if (!isPlainObject(template)) {
                throw new Error('It does not hold a flow template.')
            }

            templates.push({ fileName, template })
        } catch (err) {
            console.error(`Skipping flow template ${fileName}: ${err.message}`)
        }
    }

    return { templates }
}

async function jsonFileNamesIn(directory) {
    try {
        const fileNames = await readdir(directory)
        return fileNames.filter((name) => name.endsWith('.json')).sort()
    } catch (err) {
        if (err.code === 'ENOENT') {
            return []
        }

        throw err
    }
}

function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function saveProtocol({ fileName, protocol }) {
    if (!isPlainObject(protocol)) {
        throw new Error('There is no protocol to save.')
    }

    if (fileName !== undefined && !isProtocolFileName(fileName)) {
        throw new Error(`Cannot save a protocol as ${fileName}.`)
    }

    const directory = absolutePathFor(PROTOCOLS_DIRECTORY)
    await mkdir(directory, { recursive: true })

    const savedAs =
        fileName ?? unusedFileNameFor(fileStemFor(protocol.name), directory)
    const filePath = path.join(directory, savedAs)

    await writeFile(filePath, `${JSON.stringify(protocol, null, 4)}\n`)
    console.log(`Saved protocol ${filePath}`)

    return { fileName: savedAs, filePath: shownPathFor(filePath) }
}

function isProtocolFileName(fileName) {
    return (
        typeof fileName === 'string' &&
        fileName.endsWith('.json') &&
        path.basename(fileName) === fileName
    )
}

async function revealProtocol({ fileName }) {
    if (!isProtocolFileName(fileName)) {
        throw new Error(`Cannot show a protocol saved as ${fileName}.`)
    }

    if (process.platform !== 'darwin') {
        throw new Error('Showing the protocol only works on macOS.')
    }

    const directory = absolutePathFor(PROTOCOLS_DIRECTORY)
    const filePath = path.join(directory, fileName)
    const args = existsSync(filePath) ? ['-R', filePath] : [directory]

    await promisify(execFile)('open', args)
    return {}
}

async function removeProtocol({ fileName, shouldDeleteFile }) {
    if (!isProtocolFileName(fileName)) {
        throw new Error(`Cannot remove a protocol saved as ${fileName}.`)
    }

    const directory = absolutePathFor(PROTOCOLS_DIRECTORY)
    const filePath = path.join(directory, fileName)

    if (!existsSync(filePath)) {
        console.log(`Protocol ${fileName} was already gone`)
        return {}
    }

    if (shouldDeleteFile) {
        await unlink(filePath)
        console.log(`Deleted protocol ${fileName}`)
        return {}
    }

    const removedDirectory = path.join(directory, REMOVED_PROTOCOLS_FOLDER)
    await mkdir(removedDirectory, { recursive: true })

    const movedAs = unusedFileNameFor(
        path.basename(fileName, '.json'),
        removedDirectory
    )
    await rename(filePath, path.join(removedDirectory, movedAs))
    console.log(
        `Moved protocol ${fileName} to ${REMOVED_PROTOCOLS_FOLDER}/${movedAs}`
    )

    return {}
}

function unusedFileNameFor(stem, directory, extension = '.json') {
    for (let number = 1; ; number++) {
        const fileName =
            number === 1
                ? `${stem}${extension}`
                : `${stem}-${number}${extension}`

        if (!existsSync(path.join(directory, fileName))) {
            return fileName
        }
    }
}

function fileStemFor(name) {
    const stem = String(name ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')

    return stem || UNTITLED_PROTOCOL_FILE_STEM
}

async function scan({ deviceNames = [] }) {
    await stopInFlight?.catch(() => {})

    if (orchestrator) {
        return { scanned: {} }
    }

    const prefixes = [
        ...new Set(
            deviceNames
                .map((name) => BLE_NAME_PREFIX_BY_DEVICE[name])
                .filter(Boolean)
        ),
    ]
    const isUsbWanted = deviceNames.some((name) => USB_DEVICES.has(name))

    const [scannedByPrefix, serialNumbers] = await Promise.all([
        Promise.all(
            prefixes.map(async (prefix) => [
                prefix,
                await scannedBleDevices(prefix),
            ])
        ).then(Object.fromEntries),
        isUsbWanted ? connectedUsbSerialNumbers() : [],
    ])

    return {
        scanned: Object.fromEntries(
            deviceNames.map((name) => [
                name,
                scannedFor(name, scannedByPrefix, serialNumbers),
            ])
        ),
    }
}

function scannedFor(name, scannedByPrefix, serialNumbers) {
    if (USB_DEVICES.has(name)) {
        return serialNumbers.map((value) => ({ value, source: 'USB' }))
    }

    return scannedByPrefix[BLE_NAME_PREFIX_BY_DEVICE[name]] ?? []
}

async function scannedBleDevices(namePrefix) {
    const ndx = LibndxAdapter.getInstance()
    const nameByUuid = new Map()

    const { status } = ndx.startBleScan({
        namePrefix,
        onScanned: (uuid, name) => nameByUuid.set(uuid, name),
    })

    if (status !== 200) {
        return []
    }

    await new Promise((resolve) => setTimeout(resolve, BLE_SCAN_MS))
    ndx.stopBleScan({ namePrefix })

    return [...nameByUuid].map(([value, source]) => ({ value, source }))
}

function connectedUsbSerialNumbers() {
    const { status, serialNumbers = [] } =
        LibndxAdapter.getInstance().discoverUsbSerialNumbers()

    return status === 200 ? serialNumbers : []
}

async function start(request) {
    const xdfRecordPath = request.xdfRecordPath
        ? absolutePathFor(request.xdfRecordPath)
        : undefined

    if (orchestrator) {
        throw new Error('A session is already running. Press Stop first.')
    }

    const cancellation = { isCancelled: false }
    startCancellation = cancellation
    const stayingAwake = keepAwake()

    try {
        const started = await startUnlessCancelled(
            request,
            xdfRecordPath,
            cancellation
        )
        stayingAwakeForSession = stayingAwake

        return {
            ...started,
            ...(!stayingAwake.isAwake() && { warning: MAY_SLEEP_WARNING }),
        }
    } catch (err) {
        stayingAwake.stop()
        throw err
    } finally {
        if (startCancellation === cancellation) {
            startCancellation = undefined
        }
    }
}

async function startUnlessCancelled(request, xdfRecordPath, cancellation) {
    await waitForPreviousSessionToStop()
    throwIfCancelled(cancellation)

    const devices = await withDetectedModels(request.devices)
    throwIfCancelled(cancellation)

    const specifications = devices.map(specificationFor)
    console.log(
        'Starting',
        JSON.stringify(specifications),
        xdfRecordPath ? `recording to ${xdfRecordPath}` : 'without recording'
    )

    const xdfHeaderInfo = describedBy(request.protocol)

    const starting = await BiosensorStreamingOrchestrator.Create({
        devices: specifications,
        xdfRecordPath,
        webSocketPortStart: WEB_SOCKET_PORT_START,
        xdfHeaderInfo,
    })
    throwIfCancelled(cancellation)

    orchestrator = starting
    sessionRequest = { devices, xdfRecordPath, xdfHeaderInfo }
    unfinishedRecordPath = xdfRecordPath

    try {
        await starting.start()
    } catch (err) {
        throwIfCancelled(cancellation)
        await cleanUpFailedStart()
        throw err
    }

    if (cancellation.isCancelled) {
        await stopConnectedAfterCancel(starting)
    }

    if (xdfRecordPath) {
        startCheckingRecording(xdfRecordPath)
    }

    console.log(
        `Streaming from ws://localhost:${WEB_SOCKET_PORT_START}, device status on ws://localhost:${DEVICE_STATUS_PORT}`
    )

    return {
        devices,
        xdfRecordPath: xdfRecordPath && shownPathFor(xdfRecordPath),
        xdfHeaderInfo,
    }
}

function throwIfCancelled(cancellation) {
    if (cancellation.isCancelled) {
        throw cancelledError()
    }
}

function cancelledError() {
    return new Error('Connecting was cancelled.')
}

async function stopConnectedAfterCancel(starting) {
    console.log('Disconnecting devices that connected after Cancel')
    await starting.stop()
    throw cancelledError()
}

async function cancelStart() {
    console.log('Cancelling Connect')
    startCancellation.isCancelled = true

    const stopping = stop()
    const settled = Promise.allSettled([
        stopInFlight,
        commandInFlight,
        stopping,
    ])

    await holdUpNextStartUntil(settled.then(() => stopping))
}

async function cleanUpFailedStart() {
    try {
        await stop()
    } catch (err) {
        console.error(err)
    }
}

async function stop() {
    console.log('Stopping')

    const stoppingOrchestrator = orchestrator
    const xdfRecordPath = sessionRequest?.xdfRecordPath
    const stayingAwake = stayingAwakeForSession
    stayingAwakeForSession = undefined
    const streamNames = connectedStreamNames()
    orchestrator = undefined
    sessionRequest = undefined
    stopCheckingRecording()

    // Saving the recording blocks this process, so tell the UI first.
    forgetGatewayStatus()
    await new Promise((resolve) => setImmediate(resolve))

    const stopping = stoppingOrchestrator?.stop()
    void Promise.allSettled([stopping]).then(() => {
        stayingAwake?.stop()
        unfinishedRecordPath = undefined
    })

    if (!stopping || (await finishesInTime(stopping))) {
        forgetGatewayStatus()
    } else {
        console.warn(
            `Did not finish stopping within ${STOP_TIMEOUT_MS / 1000} s. Finishing in the background.`
        )
        unfinishedStop = stopping
            .catch((err) => console.error(err))
            .finally(() => {
                forgetGatewayStatus()
                unfinishedStop = undefined
            })
    }

    if (!xdfRecordPath || !existsSync(xdfRecordPath)) {
        return {}
    }

    lastSavedRecordPath = xdfRecordPath
    return {
        savedRecordPath: shownPathFor(xdfRecordPath),
        report: unfinishedStop
            ? undefined
            : await reportOn(xdfRecordPath, streamNames),
    }
}

function connectedStreamNames() {
    return JSON.parse(latestGatewayStatus).devices.flatMap(({ streams }) =>
        streams.map(({ name }) => name)
    )
}

async function reportOn(xdfRecordPath, streamNames) {
    try {
        const report = reportOnRecording(
            await readFile(xdfRecordPath),
            streamNames
        )
        console.log('Recording report', JSON.stringify(report))
        return report
    } catch (err) {
        console.error(`Could not check ${xdfRecordPath}: ${err.message}`)
        return undefined
    }
}

async function finishesInTime(stopping) {
    return await Promise.race([
        stopping.then(() => true),
        delay(STOP_TIMEOUT_MS, false, { ref: false }),
    ])
}

function holdUpNextStartUntil(stopped) {
    const held = stopped.finally(() => {
        if (stopInFlight === held) {
            stopInFlight = undefined
        }
    })
    stopInFlight = held

    return held
}

async function waitForPreviousSessionToStop() {
    await stopInFlight?.catch(() => {})

    if (unfinishedStop) {
        console.log('Waiting for the previous session to finish stopping')
        await unfinishedStop
    }
}

async function statusOnceIdle() {
    await commandInFlight?.catch(() => {})

    if (!sessionRequest) {
        return {}
    }

    const { devices, xdfRecordPath, xdfHeaderInfo } = sessionRequest

    return {
        devices,
        xdfRecordPath: xdfRecordPath && shownPathFor(xdfRecordPath),
        xdfHeaderInfo,
    }
}

async function handle(message, origin) {
    const { command, ...request } = JSON.parse(message.toString())

    if (command === 'status') {
        return await statusOnceIdle()
    }

    if (command === 'chooseDirectory') {
        const directory = await chooseDirectory()
        return { directory: directory && shownPathFor(directory) }
    }

    if (command === 'scan') {
        return await scan(request)
    }

    if (command === 'listProtocols') {
        return await listProtocols()
    }

    if (command === 'listRecordings') {
        return await listRecordings(request)
    }

    if (command === 'listArchivedRecordings') {
        return await listArchivedRecordings(request)
    }

    if (command === 'readRecording') {
        return await readRecording(request, origin)
    }

    if (command === 'openRecordingFolder') {
        return await openRecordingFolder(request, origin)
    }

    if (command === 'archiveRecordings') {
        return await archiveRecordings(request, origin)
    }

    if (command === 'restoreRecordings') {
        return await restoreRecordings(request, origin)
    }

    if (command === 'deleteRecordings') {
        return await deleteRecordings(request, origin)
    }

    if (command === 'listFlowTemplates') {
        return await listFlowTemplates()
    }

    if (command === 'saveProtocol') {
        return await saveProtocol(request)
    }

    if (command === 'revealProtocol') {
        return await revealProtocol(request)
    }

    if (command === 'removeProtocol') {
        return await removeProtocol(request)
    }

    if (command === 'revealRecording') {
        await revealRecording()
        return {}
    }

    if (command === 'deleteRecording') {
        await deleteRecording(request)
        return {}
    }

    if (command === 'listVoices') {
        return await listVoices()
    }

    if (command === 'speakCue') {
        return await speakCue(request)
    }

    if (command === 'stopCue') {
        stopCue()
        return {}
    }

    if (command === 'stop' && startCancellation) {
        await cancelStart()
        return {}
    }

    const isStartAfterStop =
        command === 'start' &&
        stopInFlight &&
        (!startCancellation || startCancellation.isCancelled)

    if (commandInFlight && !isStartAfterStop) {
        throw new Error('Busy with another command.')
    }

    const running = run(command, request)
    commandInFlight = running

    try {
        return (await running) ?? {}
    } finally {
        if (commandInFlight === running) {
            commandInFlight = undefined
        }
    }
}

async function run(command, request) {
    if (command === 'start') {
        return await start(request)
    } else if (command === 'stop') {
        return await holdUpNextStartUntil(stop())
    } else {
        throw new Error(`Unknown command: ${command}`)
    }
}

const server = new WebSocketServer({ port: COMMAND_PORT })

server.on('connection', (client, { headers }) => {
    client.on('message', async (message) => {
        try {
            client.send(JSON.stringify(await handle(message, headers.origin)))
        } catch (err) {
            console.error(err)
            client.send(JSON.stringify({ error: err.message.trim() }))
        }
    })
})

// Firefox delays reconnecting to a port after failed attempts, so the UI's
// device status socket must find this port open even between sessions.
const deviceStatusServer = new WebSocketServer({ port: DEVICE_STATUS_PORT })
let latestDeviceStatus = NO_DEVICES_STATUS
let latestGatewayStatus = NO_DEVICES_STATUS
let recordingCheck
let gatewayStatusSocket

deviceStatusServer.on('connection', (client) => client.send(latestDeviceStatus))

function relayDeviceStatus(gatewayStatus) {
    latestGatewayStatus = gatewayStatus

    const payload = withRecordedStreams(gatewayStatus)
    latestDeviceStatus = payload

    for (const client of deviceStatusServer.clients) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(payload)
        }
    }
}

function withRecordedStreams(gatewayStatus) {
    if (!recordingCheck) {
        return gatewayStatus
    }

    const { devices, ...rest } = JSON.parse(gatewayStatus)

    return JSON.stringify({
        ...rest,
        devices: devices.map((device) => ({
            ...device,
            streams: device.streams.map((stream) => ({
                ...stream,
                isBeingRecorded: recordingCheck.recorded.isBeingRecorded(
                    stream,
                    performance.now()
                ),
            })),
        })),
    })
}

function startCheckingRecording(filePath) {
    const check = { recorded: followRecordedStreams(), numBytesRead: 0 }
    recordingCheck = check

    const checkRepeatedly = async () => {
        while (recordingCheck === check) {
            try {
                await readNewBytesOf(filePath, check)
            } catch (err) {
                console.error(`Could not check ${filePath}: ${err.message}`)
            }

            if (
                recordingCheck === check &&
                withRecordedStreams(latestGatewayStatus) !== latestDeviceStatus
            ) {
                relayDeviceStatus(latestGatewayStatus)
            }

            await delay(RECORDING_CHECK_MS, undefined, { ref: false })
        }
    }

    void checkRepeatedly()
}

async function readNewBytesOf(filePath, check) {
    if (!existsSync(filePath)) {
        return
    }

    const file = await open(filePath)

    try {
        const { size } = await file.stat()
        const { bytesRead, buffer } = await file.read({
            buffer: Buffer.alloc(size - check.numBytesRead),
            position: check.numBytesRead,
        })

        check.numBytesRead += bytesRead
        check.recorded.read(buffer.subarray(0, bytesRead), performance.now())
    } finally {
        await file.close()
    }
}

function stopCheckingRecording() {
    recordingCheck = undefined
}

function followGatewayStatus() {
    const gateway = new WebSocket(`ws://localhost:${GATEWAY_STATUS_PORT}`)
    gatewayStatusSocket = gateway
    let wasOpen = false

    gateway.on('open', () => (wasOpen = true))
    gateway.on('message', (data) => {
        if (!stopInFlight && !unfinishedStop) {
            relayDeviceStatus(data.toString())
        }
    })
    gateway.on('error', () => {})
    gateway.on('close', () => {
        if (wasOpen) {
            relayDeviceStatus(NO_DEVICES_STATUS)
        }
        setTimeout(followGatewayStatus, GATEWAY_STATUS_RETRY_MS)
    })
}

function forgetGatewayStatus() {
    gatewayStatusSocket?.terminate()
    relayDeviceStatus(NO_DEVICES_STATUS)
}

followGatewayStatus()

console.log(`Waiting for Connect on ws://localhost:${COMMAND_PORT}.`)
console.log('Run `yarn dev`, pick biosensors, and click Connect. Ctrl+C stops.')

let isExiting = false

process.on('SIGINT', () => {
    if (isExiting) {
        console.log('Exiting without waiting for the session to stop')
        process.exit(1)
    }

    isExiting = true
    console.log('Stopping before exiting. Press Ctrl+C again to exit now.')

    finishesInTime(Promise.allSettled([stopInFlight, stop()])).finally(() =>
        process.exit(0)
    )
})
