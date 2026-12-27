import { spawn, type SpawnOptions } from 'node:child_process'

// Each helper also ends with the given process, so a crash never leaves the
// computer awake.
export default function keepAwake(
    platform: string = process.platform,
    pid: number = process.pid
): StayingAwake {
    const helperCommand = helperCommandFor(platform, pid)

    if (!helperCommand) {
        return { isAwake: () => false, stop: () => {} }
    }

    const [command, ...args] = helperCommand
    const helper = spawnHelper(command, args, {
        stdio: 'ignore',
        windowsHide: true,
    })
    let isRunning = true

    const markEnded = () => {
        isRunning = false
    }

    helper.on('error', markEnded)
    helper.on('exit', markEnded)

    const stop = () => {
        markEnded()
        helper.kill()
    }

    return { isAwake: () => isRunning, stop }
}

function helperCommandFor(platform: string, pid: number) {
    switch (platform) {
        case 'darwin':
            return ['caffeinate', '-i', '-w', `${pid}`]
        case 'linux':
            return [
                'systemd-inhibit',
                '--what=idle:sleep',
                '--who=Personomic',
                '--why=A session is running',
                'tail',
                `--pid=${pid}`,
                '-f',
                '/dev/null',
            ]
        case 'win32':
            return [
                'powershell.exe',
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                stayAwakeOnWindowsScript(pid),
            ]
        default:
            return undefined
    }
}

function stayAwakeOnWindowsScript(pid: number) {
    return [
        `$power = Add-Type -Name Power -Namespace Personomic -PassThru -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'`,
        `if ($power::SetThreadExecutionState([uint32]${stayAwakeFlags}) -eq 0) { exit 1 }`,
        `Wait-Process -Id ${pid}`,
    ].join('; ')
}

const untilChanged = 0x80000000
const systemRequired = 0x00000001
const stayAwakeFlags = untilChanged + systemRequired

export interface StayingAwake {
    isAwake: () => boolean
    stop: () => void
}

interface Helper {
    on(event: 'error' | 'exit', listener: () => void): unknown
    kill(): boolean
}

type SpawnHelper = (
    command: string,
    args: string[],
    options: SpawnOptions
) => Helper

// Test doubles

let spawnHelper: SpawnHelper = spawn

export function setSpawnHelper(nextSpawnHelper: SpawnHelper) {
    spawnHelper = nextSpawnHelper
}
