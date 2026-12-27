export let downloadFile = downloadThroughBrowser

export function setDownloadFile(nextDownloadFile: typeof downloadFile) {
    downloadFile = nextDownloadFile
}

export function downloadThroughBrowser(file: File) {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')

    link.href = url
    link.download = file.name
    link.click()

    setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
