import '@xyflow/react/dist/style.css'

import {
    LateralFlowGraph,
    LateralFlowGraphProps,
    LateralizedEdge,
    SimpleNode,
} from '@neurodevs/react-connectivity-graphs/build/exports.js'
import React, { useState } from 'react'

export interface SignalFlowGraphProps {
    flow: Flow
}

const SignalFlowGraph: React.FC<SignalFlowGraphProps> = ({ flow }) => {
    const { nodes, edges } = flow

    const [inputSides, setInputSides] = useState<Record<Side, boolean>>({
        left: true,
        right: true,
    })

    if (nodes.length === 0) {
        return null
    }

    const { hidden, dimmed } = inactivePartsOf(flow, inputSides)

    return (
        <div
            className="signal-flow"
            data-hidden-connections={hidden.join(' ')}
            data-dimmed-structures={dimmed.join(' ')}
        >
            <style>{cssHiding(hidden, dimmed)}</style>
            <fieldset className="signal-flow__inputs">
                <legend>Show signals that start on the</legend>
                {sides.map((side) => (
                    <label key={side} className="signal-flow__input">
                        <input
                            type="checkbox"
                            checked={inputSides[side]}
                            onChange={(change) =>
                                setInputSides({
                                    ...inputSides,
                                    [side]: change.target.checked,
                                })
                            }
                        />
                        {sideNames[side]}
                    </label>
                ))}
            </fieldset>
            <LateralFlowGraphComponent
                nodes={nodes}
                edges={edges}
                viewPadding={roomForFullNames}
            />
        </div>
    )
}

export default SignalFlowGraph

export interface Flow {
    nodes: SimpleNode[]
    edges: LateralizedEdge[]
}

const roomForFullNames = 1

type Side = 'left' | 'right'

const sides: Side[] = ['left', 'right']

const sideNames: Record<Side, string> = { left: 'Left', right: 'Right' }

function inactivePartsOf(flow: Flow, inputSides: Record<Side, boolean>) {
    const connections = sidedConnectionsOf(flow.edges)

    if (sides.every((side) => inputSides[side])) {
        return { hidden: [], dimmed: [] }
    }

    const reached = new Set(
        inputsOf(flow).flatMap((id) =>
            sides
                .filter((side) => inputSides[side])
                .map((side) => `${id}-${side}`)
        )
    )

    let hasGrown = true

    while (hasGrown) {
        hasGrown = false

        for (const { from, to } of connections) {
            if (reached.has(from) && !reached.has(to)) {
                reached.add(to)
                hasGrown = true
            }
        }
    }

    return {
        hidden: connections
            .filter(({ from }) => !reached.has(from))
            .map(({ id }) => id),
        dimmed: flow.nodes
            .flatMap(({ id }) => sides.map((side) => `${id}-${side}`))
            .filter((structure) => !reached.has(structure)),
    }
}

function inputsOf(flow: Flow) {
    return flow.nodes
        .map(({ id }) => id)
        .filter(
            (id) =>
                !flow.edges.some(
                    ({ source, target }) => target === id && source !== id
                )
        )
}

function sidedConnectionsOf(edges: LateralizedEdge[]) {
    return edges.flatMap((edge) =>
        sides.flatMap((sourceSide) =>
            targetSidesOf(edge, sourceSide).map((targetSide) => ({
                id: `${edge.id}-${sourceSide}-${targetSide}`,
                from: `${edge.source}-${sourceSide}`,
                to: `${edge.target}-${targetSide}`,
            }))
        )
    )
}

function targetSidesOf(edge: LateralizedEdge, sourceSide: Side): Side[] {
    const otherSide: Side = sourceSide === 'left' ? 'right' : 'left'

    switch (edge.side) {
        case 'ipsilateral':
            return [sourceSide]
        case 'contralateral':
            return [otherSide]
        case 'bilateral':
            return [sourceSide, otherSide]
    }
}

function cssHiding(hidden: string[], dimmed: string[]) {
    const selectorsFor = (ids: string[]) =>
        ids.map((id) => `.signal-flow [data-id="${id}"]`).join(',\n')

    return [
        hidden.length > 0 && `${selectorsFor(hidden)} { display: none; }`,
        dimmed.length > 0 && `${selectorsFor(dimmed)} { opacity: 0.25; }`,
    ]
        .filter(Boolean)
        .join('\n')
}

let LateralFlowGraphComponent: React.FC<LateralFlowGraphProps> =
    LateralFlowGraph

export function setLateralFlowGraphComponent(
    component: React.FC<LateralFlowGraphProps>
) {
    LateralFlowGraphComponent = component
}
