import { unzipSync } from 'fflate'

export default async function contentsOfZip(zip: File) {
    const bytes = await new Promise<ArrayBuffer>((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as ArrayBuffer)
        reader.readAsArrayBuffer(zip)
    })

    return Object.fromEntries(
        Object.entries(unzipSync(new Uint8Array(bytes))).map(
            ([name, contents]) => [name, [...contents]]
        )
    )
}
