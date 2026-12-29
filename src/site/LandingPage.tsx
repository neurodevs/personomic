import React from 'react'

import { DEVICE_NAMES } from '@neurodevs/node-biosensors/build/types.js'
import logoUrl from '../../brand/personomic-logo.svg'

export const productionDemoUrl = 'https://demo.personomic.app/'

const LandingPage: React.FC<LandingPageProps> = ({
    demoUrl = productionDemoUrl,
}) => (
    <div className="landing">
        <header className="nav">
            <a className="nav__brand" href="/">
                <img className="nav__logo" src={logoUrl} alt="" />
                <span className="nav__wordmark">Personomic</span>
            </a>
            <nav className="nav__links" aria-label="Sections">
                <a href="#features">Features</a>
                <a href="#biosensors">Biosensors</a>
                <a href="#open-source">Open source</a>
            </nav>
            <a className="button button--small" href={demoUrl}>
                Open the demo
            </a>
        </header>

        <main>
            <section className="hero" aria-labelledby="hero-heading">
                <div className="hero__text">
                    <p className="eyebrow">
                        Precision neuroinformatics for an N of 1
                    </p>
                    <h1 id="hero-heading" className="hero__heading">
                        Biosignal experiments, built around one person.
                    </h1>
                    <p className="hero__lead">
                        Personomic streams brain, heart, breath, and motion from
                        consumer and research biosensors at once, records them
                        on one synchronized clock, and runs the same protocol
                        every session, so you can study a single person with the
                        rigor of a lab.
                    </p>
                    <div className="hero__actions">
                        <a className="button" href={demoUrl}>
                            Try the demo →
                        </a>
                        <a className="button button--ghost" href="#biosensors">
                            See supported biosensors
                        </a>
                    </div>
                    <p className="hero__note">
                        No sign-up or hardware needed. The demo runs the real
                        app with simulated biosensors, right in your browser.
                    </p>
                </div>
            </section>

            <section className="live" aria-label="Live demo">
                <div className="live__frame">
                    <div className="live__bar" aria-hidden="true">
                        <span className="live__dots">
                            <i />
                            <i />
                            <i />
                        </span>
                        <span className="live__status">
                            Simulated Muse S Athena · recording
                        </span>
                    </div>
                    <iframe
                        className="live__app"
                        title="Personomic demo, recording a simulated Muse S Athena"
                        src={`${demoUrl}?autostart`}
                    />
                </div>
                <p className="live__caption">
                    This is the real app, recording a simulated headband. Scroll
                    and click around inside it, or{' '}
                    <a href={demoUrl}>open the full demo with guided tours →</a>
                </p>
            </section>

            <ul className="facts" aria-label="At a glance">
                {facts.map(({ value, label }) => (
                    <li key={label} className="facts__item">
                        <span className="facts__value">{value}</span>
                        <span className="facts__label">{label}</span>
                    </li>
                ))}
            </ul>

            <section
                id="features"
                className="section"
                aria-labelledby="features-heading"
            >
                <SectionHeading
                    id="features-heading"
                    eyebrow="Features"
                    title="Everything a single-subject study needs"
                    lead="From the first time you put on a headband to the dataset you analyze, in one place."
                />
                <ul className="features">
                    {features.map(({ title, description, color }) => (
                        <li
                            key={title}
                            className="card features__item"
                            style={accentOf(color)}
                        >
                            <h3 className="card__title">{title}</h3>
                            <p className="card__text">{description}</p>
                        </li>
                    ))}
                </ul>
            </section>

            <section className="section" aria-labelledby="steps-heading">
                <SectionHeading
                    id="steps-heading"
                    eyebrow="How it works"
                    title="From headband to dataset in three steps"
                />
                <ol className="steps">
                    {steps.map(({ title, description }, index) => (
                        <li key={title} className="steps__item">
                            <span className="steps__number">{index + 1}</span>
                            <h3 className="card__title">{title}</h3>
                            <p className="card__text">{description}</p>
                        </li>
                    ))}
                </ol>
            </section>

            <section
                id="biosensors"
                className="section"
                aria-labelledby="biosensors-heading"
            >
                <SectionHeading
                    id="biosensors-heading"
                    eyebrow="Biosensors"
                    title="Works with the biosensors you already have"
                    lead="From consumer EEG headbands to research-grade caps and chest straps. Connect several at once, even two of the same model on two people."
                />
                <ul className="biosensors" aria-label="Supported biosensors">
                    {biosensors.map(
                        ({ kind, models, connection, measures, note }) => (
                            <li key={kind} className="card biosensors__item">
                                <p className="biosensors__kind">{kind}</p>
                                <ul className="biosensors__models">
                                    {models.map((model) => (
                                        <li key={model}>{model}</li>
                                    ))}
                                </ul>
                                <ul
                                    className="biosensors__measures"
                                    aria-label="Measures"
                                >
                                    {measures.map(({ name, signal }) => (
                                        <li
                                            key={name}
                                            className="tag"
                                            style={accentOf(
                                                signalColors[signal]
                                            )}
                                        >
                                            {name}
                                        </li>
                                    ))}
                                </ul>
                                {note && (
                                    <p className="biosensors__note">{note}</p>
                                )}
                                <p className="biosensors__connection">
                                    {connection}
                                </p>
                            </li>
                        )
                    )}
                </ul>
            </section>

            <section className="section" aria-labelledby="standards-heading">
                <SectionHeading
                    id="standards-heading"
                    eyebrow="Your data"
                    title="Open standards, kept on your own computer"
                />
                <ul className="standards">
                    {standards.map(({ title, description }) => (
                        <li key={title} className="standards__item">
                            <h3 className="card__title">{title}</h3>
                            <p className="card__text">{description}</p>
                        </li>
                    ))}
                </ul>
            </section>

            <section
                id="open-source"
                className="section"
                aria-labelledby="open-source-heading"
            >
                <SectionHeading
                    id="open-source-heading"
                    eyebrow="Open source"
                    title="Open source, from Bluetooth to brain graphs"
                    lead="Personomic is MIT licensed, and so is every building block beneath it. Use them in your own projects."
                />
                <ul className="libraries" aria-label="Open-source libraries">
                    {libraries.map(({ name, description }) => (
                        <li key={name} className="libraries__item">
                            <a
                                className="libraries__name"
                                href={`https://github.com/neurodevs/${name}`}
                            >
                                {name}
                            </a>
                            <p className="libraries__text">{description}</p>
                        </li>
                    ))}
                </ul>
            </section>

            <section className="closing" aria-labelledby="closing-heading">
                <h2 id="closing-heading" className="closing__heading">
                    See it run in under a minute.
                </h2>
                <p className="closing__lead">
                    Guided tours click through a live session, a replay,
                    protocols, and real-time analytics, one step at a time.
                </p>
                <a className="button" href={demoUrl}>
                    Open the demo →
                </a>
            </section>
        </main>

        <footer className="footer">
            <span className="footer__brand">
                <img className="nav__logo" src={logoUrl} alt="" />
                Personomic
            </span>
            <span>
                Open source under the MIT license ·{' '}
                <a href="https://github.com/neurodevs/personomic">GitHub</a>
            </span>
        </footer>
    </div>
)

export default LandingPage

export interface LandingPageProps {
    demoUrl?: string
}

const SectionHeading: React.FC<{
    id: string
    eyebrow: string
    title: string
    lead?: string
}> = ({ id, eyebrow, title, lead }) => (
    <div className="section__heading">
        <p className="eyebrow">{eyebrow}</p>
        <h2 id={id} className="section__title">
            {title}
        </h2>
        {lead && <p className="section__lead">{lead}</p>}
    </div>
)

function accentOf(color: string): Record<string, string> {
    return { '--accent': color }
}

const facts = [
    { value: String(DEVICE_NAMES.length), label: 'biosensor models' },
    { value: '1', label: 'clock for every stream' },
    { value: '0', label: 'installs to try it' },
]

const features = [
    {
        title: 'Many biosensors, one session',
        description:
            'Stream EEG headbands, caps, chest straps, and room sensors side by side. Nearby devices are found for you, and nicknames tell two people’s headbands apart.',
        color: '#2c9dcc',
    },
    {
        title: 'Synchronized recording',
        description:
            'Every stream is timestamped on one shared clock and saved to a single XDF file, so a heartbeat lines up with the brainwave it happened beside.',
        color: '#6fc393',
    },
    {
        title: 'Real-time analytics',
        description:
            'Watch EEG band power from delta to gamma, heartbeats detected as they arrive, heart rate, and heart rate variability (HRV).',
        color: '#f2545b',
    },
    {
        title: 'Repeatable protocols',
        description:
            'Lay out phases, blocks, and trials with timed events, spoken cues, and baselines. Save it as a file and share it, so every session runs the same way.',
        color: '#f2a651',
    },
    {
        title: 'Replay in the browser',
        description:
            'Open any XDF recording and play it with its original timing. Pause, scrub, loop, or speed it up to 100× to skim a long session.',
        color: '#2ebabc',
    },
    {
        title: 'Signal flow models',
        description:
            'Map how a signal is thought to travel through the nervous system, side by side, with conduction times estimated from your own height.',
        color: '#f26958',
    },
]

const steps = [
    {
        title: 'Add your biosensors',
        description:
            'Pick them from a menu, or start from a saved protocol. Personomic scans for them nearby and remembers each one for next time.',
    },
    {
        title: 'Connect and record',
        description:
            'Watch every signal live as it arrives and record it all to one file. If a device drops out, it reconnects on its own.',
    },
    {
        title: 'Replay and analyze',
        description:
            'Play the session back in Personomic, or open the file in Python, MATLAB, or EEGLAB for your own analysis.',
    },
]

const signalColors = {
    brain: '#2c9dcc',
    heart: '#f2545b',
    breath: '#6fc393',
    motion: '#f2a651',
    muscle: '#f26958',
    room: '#2ebabc',
}

type Signal = keyof typeof signalColors

const biosensors: {
    kind: string
    models: string[]
    connection: string
    measures: { name: string; signal: Signal }[]
    note?: string
}[] = [
    {
        kind: 'EEG headband with optics',
        models: ['Muse S Athena'],
        connection: 'Bluetooth',
        measures: [
            { name: 'EEG', signal: 'brain' },
            { name: 'Blood flow optics', signal: 'heart' },
            { name: 'Accelerometer', signal: 'motion' },
            { name: 'Gyroscope', signal: 'motion' },
        ],
    },
    {
        kind: 'EEG headbands',
        models: ['Muse S Gen 2', 'Muse S Gen 1', 'Muse 2', 'Muse 1 Gen 2'],
        connection: 'Bluetooth',
        measures: [
            { name: 'EEG', signal: 'brain' },
            { name: 'PPG heartbeat', signal: 'heart' },
            { name: 'Accelerometer', signal: 'motion' },
            { name: 'Gyroscope', signal: 'motion' },
        ],
        note: 'Not sure which Muse you have? Personomic can detect it.',
    },
    {
        kind: '8-channel biopotential board',
        models: ['OpenBCI Cyton'],
        connection: 'USB dongle',
        measures: [
            { name: 'EEG', signal: 'brain' },
            { name: 'EMG', signal: 'muscle' },
            { name: 'ECG', signal: 'heart' },
            { name: 'EOG', signal: 'brain' },
            { name: 'Accelerometer', signal: 'motion' },
        ],
    },
    {
        kind: '20-channel dry EEG headset',
        models: ['Cognionics Quick-20r'],
        connection: 'USB receiver',
        measures: [
            { name: 'EEG', signal: 'brain' },
            { name: 'Accelerometer', signal: 'motion' },
        ],
    },
    {
        kind: 'Chest strap',
        models: ['Polar H10'],
        connection: 'Bluetooth',
        measures: [
            { name: 'ECG', signal: 'heart' },
            { name: 'Heart rate', signal: 'heart' },
            { name: 'R-to-R intervals', signal: 'heart' },
            { name: 'Accelerometer', signal: 'motion' },
        ],
    },
    {
        kind: 'Chest strap',
        models: ['Polar H9'],
        connection: 'Bluetooth',
        measures: [
            { name: 'Heart rate', signal: 'heart' },
            { name: 'R-to-R intervals', signal: 'heart' },
        ],
    },
    {
        kind: 'Chest strap',
        models: ['Zephyr BioHarness 3.0'],
        connection: 'Bluetooth',
        measures: [
            { name: 'ECG', signal: 'heart' },
            { name: 'R-to-R intervals', signal: 'heart' },
            { name: 'Respiration', signal: 'breath' },
            { name: 'Accelerometer', signal: 'motion' },
        ],
    },
    {
        kind: 'Room sensor',
        models: ['Govee Thermohygrometer H5074'],
        connection: 'Bluetooth',
        measures: [
            { name: 'Temperature', signal: 'room' },
            { name: 'Humidity', signal: 'room' },
        ],
        note: 'Log the room’s conditions beside your body’s.',
    },
]

const standards = [
    {
        title: 'Lab Streaming Layer',
        description:
            'Streams share the clock used across neuroscience labs, timestamped as close to each device as possible.',
    },
    {
        title: 'XDF recordings',
        description:
            'Sessions are saved in the open format that Python, MATLAB, and EEGLAB already read, with each biosensor’s settings and nickname.',
    },
    {
        title: 'Plain files you own',
        description:
            'Recordings, protocols, and models are files in a Personomic folder on your computer. Nothing is uploaded anywhere.',
    },
]

const libraries = [
    {
        name: 'node-biosensors',
        description:
            'Connects to every supported biosensor and streams them together.',
    },
    {
        name: 'libndx',
        description:
            'Native Bluetooth and USB acquisition with accurate timestamps.',
    },
    {
        name: 'ndx-native',
        description:
            'Node adapters for Lab Streaming Layer, XDF, and LabRecorder.',
    },
    {
        name: 'node-lsl',
        description: 'Lab Streaming Layer for Node.js.',
    },
    {
        name: 'node-xdf',
        description: 'Read and record XDF files in Node.js.',
    },
    {
        name: 'node-signal-processing',
        description:
            'Fourier transforms, bandpass filters, and peak detection.',
    },
    {
        name: 'node-biosignal-processing',
        description: 'Heartbeat detection, heart rate, and HRV from PPG.',
    },
    {
        name: 'react-connectivity-graphs',
        description:
            'Interactive graphs of how signals flow between structures.',
    },
    {
        name: 'hemistat',
        description:
            'Hemispheric analysis of brain imaging stat maps, in Python.',
    },
]
