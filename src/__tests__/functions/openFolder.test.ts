import { EventEmitter } from 'node:events'

import { test, assert } from '@neurodevs/node-tdd'

import openFolder, { setSpawnOpener } from '../../functions/openFolder'
import AbstractPackageTest from '../AbstractPackageTest'

export default class OpenFolderTest extends AbstractPackageTest {
    private static spawned: { command: string; args: string[] }[]
    private static opener: EventEmitter

    protected static async beforeEach() {
        await super.beforeEach()

        this.spawned = []
        setSpawnOpener((command, args) => {
            this.spawned.push({ command, args: [...args] })
            this.opener = new EventEmitter()
            return this.opener
        })
    }

    @test()
    protected static async opensWithTheFileManagerOfEachSystem() {
        for (const platform of ['darwin', 'linux', 'win32', 'freebsd']) {
            const opening = openFolder('/data', platform)
            this.opener.emit('exit', 0)
            await opening
        }

        assert.isEqualDeep(
            this.spawned,
            [
                { command: 'open', args: ['/data'] },
                { command: 'xdg-open', args: ['/data'] },
                { command: 'explorer.exe', args: ['/data'] },
                { command: 'xdg-open', args: ['/data'] },
            ],
            'Did not open with the file manager of each system!'
        )
    }

    @test()
    protected static async failsIfFileManagerCannotStart() {
        const message = this.messageFrom(openFolder('/data', 'linux'))
        this.opener.emit('error', new Error('spawn xdg-open ENOENT'))

        assert.isEqual(
            await message,
            'Could not open /data: spawn xdg-open ENOENT',
            'Did not fail if the file manager could not start!'
        )
    }

    @test()
    protected static async failsIfFileManagerExitsWithAnError() {
        const message = this.messageFrom(openFolder('/data', 'linux'))
        this.opener.emit('exit', 3)

        assert.isEqual(
            await message,
            'Could not open /data: xdg-open exited with code 3',
            'Did not fail if the file manager exited with an error!'
        )
    }

    @test()
    protected static async ignoresExitCodeOnWindows() {
        const message = this.messageFrom(openFolder('/data', 'win32'))
        this.opener.emit('exit', 1)

        assert.isEqual(
            await message,
            undefined,
            'Did not ignore the exit code on Windows!'
        )
    }

    private static messageFrom(opening: Promise<void>) {
        return opening.then(
            () => undefined,
            (err: Error) => err.message
        )
    }
}
