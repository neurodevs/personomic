import { EventEmitter } from 'node:events'

import { test, assert } from '@neurodevs/node-tdd'

import keepAwake, { setSpawnHelper } from '../../functions/keepAwake'
import AbstractPackageTest from '../AbstractPackageTest'

export default class KeepAwakeTest extends AbstractPackageTest {
    private static spawned: { command: string; args: string[] }[]
    private static helper: FakeHelper

    protected static async beforeEach() {
        await super.beforeEach()

        this.spawned = []
        setSpawnHelper((command, args) => {
            this.spawned.push({ command, args: [...args] })
            this.helper = new FakeHelper()
            return this.helper
        })
    }

    @test()
    protected static async preventsIdleSleepOnMacOsUntilTheProcessEnds() {
        keepAwake('darwin', 42)

        assert.isEqualDeep(
            this.spawned,
            [{ command: 'caffeinate', args: ['-i', '-w', '42'] }],
            'Did not keep macOS awake!'
        )
    }

    @test()
    protected static async preventsSleepOnLinuxUntilTheProcessEnds() {
        keepAwake('linux', 42)

        assert.isEqualDeep(
            this.spawned,
            [
                {
                    command: 'systemd-inhibit',
                    args: [
                        '--what=idle:sleep',
                        '--who=Personomic',
                        '--why=A session is running',
                        'tail',
                        '--pid=42',
                        '-f',
                        '/dev/null',
                    ],
                },
            ],
            'Did not keep Linux awake!'
        )
    }

    @test()
    protected static async preventsSleepOnWindowsUntilTheProcessEnds() {
        keepAwake('win32', 42)

        const [{ command, args }] = this.spawned
        const script = args.at(-1)!

        assert.isEqualDeep(
            {
                command,
                options: args.slice(0, -1),
                asksToStayAwake: script.includes(
                    'SetThreadExecutionState([uint32]2147483649)'
                ),
                endsWithProcess: script.endsWith('Wait-Process -Id 42'),
            },
            {
                command: 'powershell.exe',
                options: ['-NoProfile', '-NonInteractive', '-Command'],
                asksToStayAwake: true,
                endsWithProcess: true,
            },
            'Did not keep Windows awake!'
        )
    }

    @test()
    protected static async isAwakeUntilStopped() {
        const staying = keepAwake('darwin', 42)
        const before = staying.isAwake()
        staying.stop()

        assert.isEqualDeep(
            [before, staying.isAwake(), this.helper.numKills],
            [true, false, 1],
            'Was not awake exactly until stopped!'
        )
    }

    @test()
    protected static async isNotAwakeIfHelperCannotStart() {
        const staying = keepAwake('linux', 42)
        this.helper.emit('error', new Error('spawn systemd-inhibit ENOENT'))

        assert.isFalse(staying.isAwake(), 'Claimed to be awake!')
    }

    @test()
    protected static async isNotAwakeOnceHelperExits() {
        const staying = keepAwake('win32', 42)
        this.helper.emit('exit', 1)

        assert.isFalse(staying.isAwake(), 'Claimed to be awake!')
    }

    @test()
    protected static async isNotAwakeOnOtherSystems() {
        const staying = keepAwake('freebsd', 42)
        staying.stop()

        assert.isEqualDeep(
            [staying.isAwake(), this.spawned],
            [false, []],
            'Claimed to be awake on an unknown system!'
        )
    }
}

class FakeHelper extends EventEmitter {
    public numKills = 0

    public kill() {
        this.numKills++
        return true
    }
}
