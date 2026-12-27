import { Zip, ZipDeflate } from 'fflate'

export default function createZip(): GrowingZip {
    const chunks: Uint8Array<ArrayBuffer>[] = []
    const usedNames = new Set<string>()

    const zip = new Zip((err, chunk) => {
        if (err) {
            throw err
        }
        chunks.push(chunk as Uint8Array<ArrayBuffer>)
    })

    return {
        add: (fileName, contents) => {
            const name = unusedNameFor(fileName, usedNames)
            usedNames.add(name)

            const entry = new ZipDeflate(name, { level: fastestLevel })
            zip.add(entry)
            entry.push(contents, true)
        },
        finish: (fileName) => {
            zip.end()
            return new File(chunks, fileName, { type: 'application/zip' })
        },
    }
}

const fastestLevel = 1

function unusedNameFor(fileName: string, usedNames: Set<string>) {
    const [, stem, extension] = fileName.match(/^(.*?)(\.[^.]*)?$/)!
    let name = fileName

    for (let copy = 2; usedNames.has(name); copy++) {
        name = `${stem}-${copy}${extension ?? ''}`
    }

    return name
}

export interface GrowingZip {
    add(fileName: string, contents: Uint8Array): void
    finish(fileName: string): File
}
