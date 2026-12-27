import { test, assert } from '@neurodevs/node-tdd'
import { render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'

import AutoStart, { recordingAMuseSAthena } from '../../demo/AutoStart'
import DemoWebSocket from '../../demo/DemoWebSocket'
import App from '../../ui/App'
import { setWebSocketComponent } from '../../ui/components/StreamMonitor'
import AbstractPackageTest from '../AbstractPackageTest'

export default class AutoStartTest extends AbstractPackageTest {
    protected static async beforeEach() {
        await super.beforeEach()

        setWebSocketComponent(DemoWebSocket as any)
        DemoWebSocket.reset()
        DemoWebSocket.latencyMs = 0
        localStorage.clear()
    }

    @test()
    protected static async performsEachStepInOrderOnceRendered() {
        render(
            <AutoStart
                steps={[
                    {
                        target: (view) =>
                            view.getByRole('button', { name: 'A' }),
                    },
                    {
                        target: (view) =>
                            view.getByRole('button', { name: 'B' }),
                    },
                ]}
            >
                <ClickLog />
            </AutoStart>
        )

        await waitFor(() => screen.getByText('AB'))

        assert.isTrue(
            screen.queryByText('AB') !== null,
            'Did not perform each step in order!'
        )
    }

    @test()
    protected static async waitsForATargetThatAppearsLater() {
        render(
            <AutoStart
                steps={[
                    {
                        target: (view) =>
                            view.getByRole('button', { name: 'A' }),
                    },
                    {
                        target: (view) =>
                            view.getByRole('button', { name: 'C' }),
                    },
                ]}
            >
                <ClickLog />
            </AutoStart>
        )

        await waitFor(() => screen.getByText('AC'))

        assert.isTrue(
            screen.queryByText('AC') !== null,
            'Did not wait for a target that appears later!'
        )
    }

    @test()
    protected static async recordsAStreamingMuseSAthenaInTheDemo() {
        render(
            <AutoStart steps={recordingAMuseSAthena}>
                <App isDemo />
            </AutoStart>
        )

        await waitFor(() => screen.getByLabelText('EEG plots'), {
            timeout: 3000,
        })

        assert.isEqualDeep(
            {
                isRecording: screen.queryByText(/^Recording to/) !== null,
                isStreamingAthena:
                    screen.queryByText('Muse S Athena') !== null &&
                    screen.queryAllByText('EEG').length > 0,
                isMenuClosed: screen.queryByRole('menu') === null,
            },
            {
                isRecording: true,
                isStreamingAthena: true,
                isMenuClosed: true,
            },
            'Did not record a streaming Muse S Athena!'
        )
    }
}

function ClickLog() {
    const [clicked, setClicked] = useState('')
    const click = (name: string) => () => setClicked((log) => log + name)

    return (
        <div>
            <button onClick={click('A')}>A</button>
            <button onClick={click('B')}>B</button>
            {clicked.startsWith('A') && <button onClick={click('C')}>C</button>}
            <p>{clicked}</p>
        </div>
    )
}
