import { within } from '@testing-library/dom'
import React, { useEffect, useRef } from 'react'

import { clickOn, targetOf, TourAction } from './TourPlayer'

export interface AutoStartProps {
    steps: TourAction[]
    children: React.ReactNode
}

const AutoStart: React.FC<AutoStartProps> = ({ steps, children }) => {
    const appRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        let isMounted = true
        const view = () => within(appRef.current!)

        const performSteps = async () => {
            for (const step of steps) {
                const target = await targetOf(step, view())

                if (!isMounted) {
                    return
                }

                await (step.act ?? clickOn)(target, view())
            }
        }

        void performSteps()

        return () => {
            isMounted = false
        }
    }, [])

    return <div ref={appRef}>{children}</div>
}

export default AutoStart

const athena = 'Muse S Athena'
const addBiosensor = { name: '+ Add biosensor' }

export const recordingAMuseSAthena: TourAction[] = [
    { target: (view) => view.getByRole('button', addBiosensor) },
    { target: (view) => view.getByRole('menuitem', { name: athena }) },
    { target: (view) => view.getByRole('button', addBiosensor) },
    { target: (view) => view.getByRole('checkbox', { name: 'Record XDF' }) },
    { target: (view) => view.getByRole('button', { name: 'Connect' }) },
    { target: (view) => view.getByRole('button', { name: /^Begin/ }) },
]
