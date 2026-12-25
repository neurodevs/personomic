#!/usr/bin/env node

// Measures the landing page's embedded live demo in a fresh headless Chrome.
//
// usage: node scripts/perf/measureLandingDemo.mjs [buildDir]
//   Without buildDir, builds the app into a temporary folder first
//   (unminified when PROFILE=1, so the profile names functions).
//
// env:
//   CPU=4             CPU slowdown
//   MOBILE=1          390x844 phone viewport at device pixel ratio 3
//   NET=slow4g|fast4g network throttling
//   WARM_S=10         seconds to let the demo run before measuring
//   MEASURE_S=15      seconds to measure
//   PROFILE=1         CPU profile, printing the TOP=25 hottest functions
//   OFFSCREEN=1       also measure with the demo scrolled off screen
//   CHECK_THROTTLE=1  print how much slower a busy loop runs in the demo,
//                     to confirm the CPU slowdown reaches the iframe
//   CHROME=path       Chrome binary (defaults to the macOS install)

import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve } from 'node:path'

const env = process.env
const SERVER_PORT = 4400
const CDP_PORT = 9400
const GIVE_UP_AFTER_MS = 300_000
const demoWindow = `document.querySelector('iframe').contentWindow`
const demoDocument = `document.querySelector('iframe')?.contentDocument`
const CHROME =
    env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const NETWORKS = {
    slow4g: {
        latency: 150,
        downloadThroughput: 1.6e6 / 8,
        uploadThroughput: 0.75e6 / 8,
    },
    fast4g: {
        latency: 40,
        downloadThroughput: 9e6 / 8,
        uploadThroughput: 1.5e6 / 8,
    },
}

const CONTENT_TYPES = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.json': 'application/json',
    '.woff2': 'font/woff2',
}

const label = [
    `cpu ${env.CPU ?? 1}x`,
    env.MOBILE ? 'mobile' : undefined,
    NETWORKS[env.NET] ? env.NET : undefined,
]
    .filter(Boolean)
    .join(' ')

const temporaryFolders = []
const buildDir = process.argv[2]
    ? resolve(process.argv[2])
    : buildIntoTemporaryFolder()
const server = serveStatically(buildDir)
const chrome = launchHeadlessChrome()
const giveUp = setTimeout(() => {
    console.error(`Gave up after ${GIVE_UP_AFTER_MS / 1000} s`)
    cleanUpAndExit(1)
}, GIVE_UP_AFTER_MS)

try {
    const cdp = await connectToFirstPage()
    await throttle(cdp)
    await measureLoad(cdp)
    await cdp.sleep(Number(env.WARM_S ?? 10) * 1000)
    await measureRun(cdp)
    if (env.OFFSCREEN) await measureOffScreen(cdp)
    if (env.CHECK_THROTTLE) await checkThrottleReach(cdp)
    await cleanUpAndExit(0)
} catch (error) {
    console.error(error)
    await cleanUpAndExit(1)
}

function buildIntoTemporaryFolder() {
    const outDir = mkdtempSync(join(tmpdir(), 'personomic-perf-build-'))
    temporaryFolders.push(outDir)
    const minify = env.PROFILE ? ['--minify', 'false'] : []
    execFileSync(
        'node_modules/.bin/vite',
        ['build', '--outDir', outDir, '--emptyOutDir', ...minify],
        { stdio: ['ignore', 'ignore', 'inherit'] }
    )
    return outDir
}

function serveStatically(root) {
    const httpServer = createServer((request, response) => {
        const path = new URL(request.url, 'http://localhost').pathname
        const file = join(root, normalize(path === '/' ? '/index.html' : path))
        if (!file.startsWith(root) || !existsSync(file)) {
            response.writeHead(404).end()
            return
        }
        response.writeHead(200, {
            'Content-Type':
                CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
        })
        response.end(readFileSync(file))
    })
    httpServer.listen(SERVER_PORT)
    return httpServer
}

function launchHeadlessChrome() {
    const profileDir = mkdtempSync(join(tmpdir(), 'personomic-perf-chrome-'))
    temporaryFolders.push(profileDir)
    return spawn(
        CHROME,
        [
            '--headless=new',
            `--remote-debugging-port=${CDP_PORT}`,
            `--user-data-dir=${profileDir}`,
            '--window-size=1400,1000',
            'about:blank',
        ],
        { stdio: 'ignore' }
    )
}

async function connectToFirstPage() {
    const targets = await retryUntilChromeAnswers(() =>
        fetch(`http://localhost:${CDP_PORT}/json`).then((r) => r.json())
    )
    const page = targets.find((target) => target.type === 'page')
    const socket = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((resolve) => socket.addEventListener('open', resolve))

    let lastId = 0
    const pending = new Map()
    const listeners = []
    socket.addEventListener('message', ({ data }) => {
        const message = JSON.parse(data)
        if (message.id)
            pending.get(message.id)?.(message.result ?? message.error)
        else listeners.forEach((listener) => listener(message))
    })

    const send = (method, params = {}) =>
        new Promise((resolve) => {
            pending.set(++lastId, resolve)
            socket.send(JSON.stringify({ id: lastId, method, params }))
        })

    const evaluate = async (expression) =>
        (
            await send('Runtime.evaluate', {
                expression,
                awaitPromise: true,
                returnByValue: true,
            })
        )?.result?.value

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

    return { send, evaluate, sleep, onEvent: (l) => listeners.push(l) }
}

async function retryUntilChromeAnswers(request) {
    for (let attempt = 0; attempt < 50; attempt++) {
        try {
            return await request()
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 200))
        }
    }
    throw new Error('Chrome did not start')
}

async function throttle({ send }) {
    await send('Page.enable')
    await send('Network.enable')
    await send('Performance.enable')
    await send('Network.setCacheDisabled', { cacheDisabled: true })
    await send('Page.addScriptToEvaluateOnNewDocument', {
        source: `
            window.__lcp = 0
            new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) window.__lcp = entry.startTime
            }).observe({ type: 'largest-contentful-paint', buffered: true })
            window.__longTasks = []
            new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) window.__longTasks.push(entry.duration)
            }).observe({ type: 'longtask', buffered: true })
        `,
    })
    if (env.MOBILE) {
        await send('Emulation.setDeviceMetricsOverride', {
            width: 390,
            height: 844,
            deviceScaleFactor: 3,
            mobile: true,
        })
    }
    if (env.CPU) {
        await send('Emulation.setCPUThrottlingRate', { rate: Number(env.CPU) })
    }
    if (NETWORKS[env.NET]) {
        await send('Network.emulateNetworkConditions', {
            offline: false,
            ...NETWORKS[env.NET],
        })
    }
}

async function measureLoad({ send, evaluate, sleep, onEvent }) {
    let bytes = 0
    onEvent((message) => {
        if (message.method === 'Network.loadingFinished') {
            bytes += message.params.encodedDataLength
        }
    })

    const navigatedAt = Date.now()
    await send('Page.navigate', {
        url: `http://localhost:${SERVER_PORT}/site.html`,
    })

    let plottingAfterMs
    for (let check = 0; check < 600 && !plottingAfterMs; check++) {
        await sleep(100)
        if (
            await evaluate(
                `Boolean(${demoDocument}?.querySelector('.stream-plot__channel'))`
            )
        ) {
            plottingAfterMs = Date.now() - navigatedAt
        }
    }

    const paint = await evaluate(`({
        fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0),
        lcp: Math.round(window.__lcp),
    })`)

    console.log(
        `[${label}] load: FCP ${paint.fcp} ms, LCP ${paint.lcp} ms, ` +
            `demo plotting after ${plottingAfterMs ?? 'never'} ms, ` +
            `${Math.round(bytes / 1024)} KB transferred (uncompressed local server)`
    )
}

async function measureRun({ send, evaluate }) {
    await evaluate(`${demoWindow}.__longTasks = []; window.__longTasks = []`)
    if (env.PROFILE) {
        await send('Profiler.enable')
        await send('Profiler.setSamplingInterval', { interval: 500 })
        await send('Profiler.start')
    }

    const before = await metricsOf(send)
    const frameGaps = await evaluate(`new Promise((resolve) => {
        const demo = ${demoWindow}
        const gaps = []
        let last = demo.performance.now()
        const start = last
        const onFrame = (now) => {
            gaps.push(now - last)
            last = now
            if (now - start < ${Number(env.MEASURE_S ?? 15) * 1000}) demo.requestAnimationFrame(onFrame)
            else resolve(gaps)
        }
        demo.requestAnimationFrame(onFrame)
    })`)
    const after = await metricsOf(send)

    const longTasks = await evaluate(
        `[...${demoWindow}.__longTasks, ...window.__longTasks]`
    )
    const heap = await send('Runtime.getHeapUsage')
    const sorted = [...frameGaps].sort((a, b) => a - b)
    const seconds = after.Timestamp - before.Timestamp
    const share = (metric) =>
        Math.round(((after[metric] - before[metric]) / seconds) * 100)
    const msPerSecond = (metric) =>
        Math.round(((after[metric] - before[metric]) / seconds) * 1000)
    const megabytes = (bytes) => Math.round(bytes / 1e6)

    console.log(
        `[${label}] run: ${Math.round(frameGaps.length / seconds)} fps, ` +
            `p50 ${Math.round(sorted[Math.floor(sorted.length / 2)])} ms, ` +
            `p95 ${Math.round(sorted[Math.floor(sorted.length * 0.95)])} ms, ` +
            `worst ${Math.round(sorted.at(-1))} ms, ` +
            `frames >50ms: ${frameGaps.filter((gap) => gap > 50).length}, ` +
            `long tasks: ${longTasks.length} (max ${Math.round(Math.max(0, ...longTasks))} ms); ` +
            `main thread ${share('TaskDuration')}% (script ${share('ScriptDuration')}%, ` +
            `layout ${msPerSecond('LayoutDuration')} ms/s, style ${msPerSecond('RecalcStyleDuration')} ms/s); ` +
            `heap ${megabytes(heap.usedSize)} MB + ${megabytes(heap.backingStorageSize)} MB arrays + ` +
            `${megabytes(heap.embedderHeapUsedSize)} MB browser`
    )

    if (env.PROFILE)
        printHottestFunctions((await send('Profiler.stop')).profile)
}

function printHottestFunctions(profile) {
    const nodesById = new Map(profile.nodes.map((node) => [node.id, node]))
    const selfTimeByFunction = new Map()
    profile.samples.forEach((nodeId, i) => {
        const { functionName, url, lineNumber } =
            nodesById.get(nodeId).callFrame
        const name = `${functionName || '(anon)'} ${url.split('/').pop()}:${lineNumber}`
        selfTimeByFunction.set(
            name,
            (selfTimeByFunction.get(name) ?? 0) + (profile.timeDeltas[i] ?? 0)
        )
    })

    const idle = '(idle) :-1'
    const busy = [...selfTimeByFunction]
        .filter(([name]) => name !== idle)
        .sort((a, b) => b[1] - a[1])
    const busyTotal = busy.reduce((sum, [, time]) => sum + time, 0)

    console.log(`[${label}] profile (share of busy time):`)
    for (const [name, time] of busy.slice(0, Number(env.TOP ?? 25))) {
        console.log(`  ${((time / busyTotal) * 100).toFixed(1)}%  ${name}`)
    }
}

async function measureOffScreen({ send, evaluate, sleep }) {
    await evaluate(`window.scrollTo(0, document.body.scrollHeight)`)
    await sleep(1500)
    const isOffScreen = await evaluate(`(() => {
        const box = document.querySelector('iframe').getBoundingClientRect()
        return box.bottom <= 0 || box.top >= innerHeight
    })()`)
    if (!isOffScreen) {
        console.log(
            `[${label}] off screen: page too short to scroll the demo away`
        )
        return
    }

    const before = await metricsOf(send)
    await sleep(10_000)
    const after = await metricsOf(send)
    const seconds = after.Timestamp - before.Timestamp
    const share = (metric) =>
        Math.round(((after[metric] - before[metric]) / seconds) * 100)

    console.log(
        `[${label}] off screen: main thread ${share('TaskDuration')}% ` +
            `(script ${share('ScriptDuration')}%)`
    )
}

async function checkThrottleReach({ send, evaluate }) {
    const busyLoopMs = () =>
        evaluate(`${demoWindow}.eval(\`(() => {
            const start = performance.now()
            let sum = 0
            for (let i = 0; i < 2e7; i++) sum += Math.sqrt(i)
            return performance.now() - start
        })()\`)`)

    await send('Emulation.setCPUThrottlingRate', { rate: 1 })
    await busyLoopMs()
    const unthrottledMs = await busyLoopMs()
    await send('Emulation.setCPUThrottlingRate', { rate: Number(env.CPU ?? 1) })
    const throttledMs = await busyLoopMs()

    console.log(
        `[${label}] throttle reach: a busy loop in the demo runs ` +
            `${(throttledMs / unthrottledMs).toFixed(1)}x slower`
    )
}

async function metricsOf(send) {
    const { metrics } = await send('Performance.getMetrics')
    return Object.fromEntries(metrics.map(({ name, value }) => [name, value]))
}

async function cleanUpAndExit(code) {
    clearTimeout(giveUp)
    server.close()
    const chromeExited = new Promise((resolve) => chrome.once('exit', resolve))
    chrome.kill()
    await chromeExited
    for (const folder of temporaryFolders) {
        rmSync(folder, { recursive: true, force: true, maxRetries: 5 })
    }
    process.exit(code)
}
