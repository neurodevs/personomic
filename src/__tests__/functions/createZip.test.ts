import { test, assert } from '@neurodevs/node-tdd'

import createZip from '../../functions/createZip'
import contentsOfZip from '../../testDoubles/Zip/contentsOfZip'
import AbstractPackageTest from '../AbstractPackageTest'

export default class CreateZipTest extends AbstractPackageTest {
    @test()
    protected static async zipsEachFileUnderItsName() {
        const zip = createZip()
        zip.add('a.xdf', new Uint8Array([1, 2, 3]))
        zip.add('b.xdf', new Uint8Array([4]))

        assert.isEqualDeep(
            await contentsOfZip(zip.finish('both.zip')),
            { 'a.xdf': [1, 2, 3], 'b.xdf': [4] },
            'Did not zip each file under its name!'
        )
    }

    @test()
    protected static async keepsFilesOfTheSameName() {
        const zip = createZip()
        zip.add('a.xdf', new Uint8Array([1]))
        zip.add('a.xdf', new Uint8Array([2]))
        zip.add('a.xdf', new Uint8Array([3]))

        assert.isEqualDeep(
            await contentsOfZip(zip.finish('all.zip')),
            { 'a.xdf': [1], 'a-2.xdf': [2], 'a-3.xdf': [3] },
            'Did not keep files of the same name!'
        )
    }

    @test()
    protected static async makesRepetitiveFilesSmaller() {
        const zip = createZip()
        zip.add('zeros.xdf', new Uint8Array(100_000))

        assert.isTrue(
            zip.finish('small.zip').size < 2000,
            'Did not make repetitive files smaller!'
        )
    }

    @test()
    protected static async namesTheZip() {
        const { name, type } = createZip().finish('named.zip')

        assert.isEqualDeep(
            { name, type },
            { name: 'named.zip', type: 'application/zip' },
            'Did not name the zip!'
        )
    }
}
