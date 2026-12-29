import React, { useEffect, useState } from 'react'

import logoUrl from '../../brand/personomic-logo.svg'

import sendToOrchestrator, {
    orchestratorUnreachableMessage,
} from '../functions/sendToOrchestrator'
import { Downsampling } from './components/StreamPlot'
import useWarningBeforeLeaving from './hooks/useWarningBeforeLeaving'
import FilesView from './views/FilesView'
import ModelsView, { emptyModel, Model } from './views/ModelsView'
import ProtocolsView, {
    hasUnsavedChanges,
    ProtocolContents,
    ProtocolFile,
    protocolFrom,
} from './views/ProtocolsView'
import SessionView from './views/SessionView'

const viewLabels: Record<View, string> = {
    session: 'Session',
    protocols: 'Protocols',
    models: 'Models',
    files: 'Files',
    demo: 'Demo',
}

const allViews = Object.keys(viewLabels) as View[]
const viewsLeftOutOfDemo: View[] = ['files', 'demo']

export interface AppProps {
    downsampling?: Downsampling
    isDemo?: boolean
    headerControls?: React.ReactNode
    landingPageUrl?: string
}

const App: React.FC<AppProps> = (props: AppProps) => {
    const {
        downsampling,
        isDemo = false,
        headerControls,
        landingPageUrl = '/site.html',
    } = props

    const views = isDemo
        ? allViews.filter((id) => !viewsLeftOutOfDemo.includes(id))
        : allViews

    const [view, setView] = useState<View>('session')
    const [protocolFiles, setProtocolFiles] = useState<ProtocolFile[]>()
    const [listingError, setListingError] = useState<string>()
    const [selectedProtocolIndex, setSelectedProtocolIndex] = useState<number>()
    const [recordingToPlay, setRecordingToPlay] = useState<File>()
    const [model, setModel] = useState<Model>(emptyModel)

    useEffect(() => {
        sendToOrchestrator<{ protocols?: ListedProtocolFile[] }>(
            { command: 'listProtocols' },
            {
                onReply: ({ error, protocols = [] }) => {
                    setListingError(error)
                    setProtocolFiles(protocols.map(protocolFileFrom))
                },
                onUnreachable: () => {
                    setListingError(orchestratorUnreachableMessage)
                    setProtocolFiles([])
                },
            }
        )
    }, [])

    const hasUnsavedProtocols = (protocolFiles ?? []).some(hasUnsavedChanges)

    useWarningBeforeLeaving(hasUnsavedProtocols)

    const changeProtocolFiles = (
        change: (files: ProtocolFile[]) => ProtocolFile[]
    ) => setProtocolFiles((previous) => change(previous ?? []))

    const playOnSessionTab = (recording: File) => {
        setRecordingToPlay(recording)
        setView('session')
    }

    return (
        <main className="app">
            <header className="app__header">
                <a
                    className="app__brand"
                    href={landingPageUrl}
                    target="_blank"
                    rel="noreferrer"
                >
                    <img className="app__logo" src={logoUrl} alt="" />
                    <span className="app__wordmark">Personomic</span>
                </a>
                <div className="app__tabs" role="tablist">
                    {views.map((id) => (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            id={tabIdOf(id)}
                            className="app__tab"
                            aria-selected={view === id}
                            aria-controls={panelIdOf(id)}
                            onClick={() => setView(id)}
                        >
                            {viewLabels[id]}
                        </button>
                    ))}
                </div>
                {headerControls && (
                    <div className="app__header-controls">{headerControls}</div>
                )}
            </header>
            <div
                role="tabpanel"
                id={panelIdOf('session')}
                aria-labelledby={tabIdOf('session')}
                hidden={view !== 'session'}
            >
                <SessionView
                    downsampling={downsampling}
                    isDemo={isDemo}
                    recordingToPlay={recordingToPlay}
                    protocolFiles={protocolFiles}
                    onProtocolFilesChange={changeProtocolFiles}
                />
            </div>
            {view === 'protocols' && (
                <div
                    role="tabpanel"
                    id={panelIdOf('protocols')}
                    aria-labelledby={tabIdOf('protocols')}
                >
                    <ProtocolsView
                        files={protocolFiles}
                        listingError={listingError}
                        onFilesChange={changeProtocolFiles}
                        selectedIndex={selectedProtocolIndex}
                        onSelectedIndexChange={setSelectedProtocolIndex}
                    />
                </div>
            )}
            {view === 'models' && (
                <div
                    role="tabpanel"
                    id={panelIdOf('models')}
                    aria-labelledby={tabIdOf('models')}
                >
                    <ModelsView model={model} onModelChange={setModel} />
                </div>
            )}
            {view === 'files' && (
                <div
                    role="tabpanel"
                    id={panelIdOf('files')}
                    aria-labelledby={tabIdOf('files')}
                >
                    <FilesView onPlay={playOnSessionTab} />
                </div>
            )}
            {view === 'demo' && (
                <div
                    role="tabpanel"
                    id={panelIdOf('demo')}
                    aria-labelledby={tabIdOf('demo')}
                >
                    <iframe
                        className="app__demo"
                        title="Personomic demo"
                        src="/demo.html"
                    />
                </div>
            )}
        </main>
    )
}

export default App

type View = 'session' | 'protocols' | 'models' | 'files' | 'demo'

interface ListedProtocolFile {
    fileName: string
    protocol: ProtocolContents
}

function protocolFileFrom(listed: ListedProtocolFile): ProtocolFile {
    const { fileName, protocol } = listed
    const read = protocolFrom(protocol)

    return { fileName, protocol: read, savedProtocol: read }
}

function tabIdOf(view: View) {
    return `app-tab-${view}`
}

function panelIdOf(view: View) {
    return `app-panel-${view}`
}
