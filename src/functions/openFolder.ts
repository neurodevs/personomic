import { spawn, type SpawnOptions } from 'node:child_process'

export default function openFolder(
    directory: string,
    platform: string = process.platform
) {
    const command = fileManagerCommandFor(platform)

    return new Promise<void>((resolve, reject) => {
        const fail = (reason: string) =>
            reject(new Error(`Could not open ${directory}: ${reason}`))

        const opener = spawnOpener(command, [directory], {
            stdio: 'ignore',
            detached: true,
        })

        opener.on('error', (err) => fail(err.message))
        opener.on('exit', (code) =>
            code === 0 || !hasMeaningfulExitCode(platform)
                ? resolve()
                : fail(`${command} exited with code ${code}`)
        )
    })
}

function fileManagerCommandFor(platform: string) {
    switch (platform) {
        case 'darwin':
            return 'open'
        case 'win32':
            return 'explorer.exe'
        default:
            return 'xdg-open'
    }
}

// Windows Explorer exits with 1 even when it opened the folder.
function hasMeaningfulExitCode(platform: string) {
    return platform !== 'win32'
}

interface Opener {
    on(event: 'error', listener: (err: Error) => void): unknown
    on(event: 'exit', listener: (code: number | null) => void): unknown
}

type SpawnOpener = (
    command: string,
    args: string[],
    options: SpawnOptions
) => Opener

// Test doubles

let spawnOpener: SpawnOpener = spawn

export function setSpawnOpener(nextSpawnOpener: SpawnOpener) {
    spawnOpener = nextSpawnOpener
}
