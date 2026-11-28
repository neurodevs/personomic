import '@xyflow/react/dist/style.css'

import {
    LateralFlowGraph,
    LateralFlowGraphProps,
    LateralizedEdge,
    SimpleNode,
} from '@neurodevs/react-connectivity-graphs/build/exports.js'
import React, { useMemo, useRef, useState } from 'react'

export interface SignalFlowGraphProps {
    flow: Flow
    heightCm?: number
}

const SignalFlowGraph: React.FC<SignalFlowGraphProps> = ({
    flow,
    heightCm = referenceHeightCm,
}) => {
    const { nodes, edges } = flow

    const cardRef = useRef<HTMLDivElement>(null)
    const [inputSides, setInputSides] = useState<Record<Side, boolean>>({
        left: true,
        right: true,
    })
    const [hovered, setHovered] = useState<HoveredConnection>()

    const drawn = useMemo(
        () => drawnGraphOf(flow, inputSides),
        [flow, inputSides]
    )

    if (nodes.length === 0) {
        return null
    }

    const hoveredConnection = hovered
        ? edges.find(({ id }) => id === hovered.connectionId)
        : undefined

    const showHoveredConnection: LateralFlowGraphProps['onEdgeMouseEnter'] = (
        event,
        edge
    ) => {
        const card = cardRef.current?.getBoundingClientRect()

        setHovered({
            connectionId: connectionIdOf(edge.id),
            x: event.clientX - (card?.left ?? 0),
            y: event.clientY - (card?.top ?? 0),
        })
    }

    return (
        <div className="signal-flow" ref={cardRef}>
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
                nodes={drawn.nodes}
                edges={drawn.edges}
                viewPadding={roomForFullNames}
                onEdgeMouseEnter={showHoveredConnection}
                onEdgeMouseLeave={() => setHovered(undefined)}
            />
            {hovered && hoveredConnection && (
                <div
                    role="tooltip"
                    className="signal-flow__tooltip"
                    style={{ left: hovered.x + 14, top: hovered.y + 14 }}
                >
                    {detailLinesOf(hoveredConnection, nodes, heightCm).map(
                        (line, index) => (
                            <div
                                key={index}
                                className={
                                    index === 0
                                        ? 'signal-flow__tooltip-title'
                                        : 'signal-flow__tooltip-line'
                                }
                            >
                                {line}
                            </div>
                        )
                    )}
                </div>
            )}
        </div>
    )
}

export default SignalFlowGraph

export interface Flow {
    nodes: SimpleNode[]
    edges: Connection[]
}

export interface Connection extends LateralizedEdge {
    lengthCm?: number
    scalesWithHeight?: boolean
    fibers?: Fiber[]
}

export interface Fiber {
    name: string
    minMps: number
    maxMps: number
}

export const referenceHeightCm = 175

interface HoveredConnection {
    connectionId: string
    x: number
    y: number
}

function connectionIdOf(drawnId: string) {
    return drawnId.split('-').slice(0, -2).join('-')
}

function detailLinesOf(
    connection: Connection,
    nodes: SimpleNode[],
    heightCm: number
) {
    const {
        source,
        target,
        side,
        lengthCm,
        scalesWithHeight,
        fibers = [],
    } = connection
    const labelOf = (id: string) =>
        nodes.find((node) => node.id === id)?.label ?? id

    const title = `${labelOf(source)} → ${labelOf(target)} · ${sideTexts[side]}`

    if (lengthCm === undefined) {
        return [title]
    }

    const personLengthCm = scalesWithHeight
        ? (lengthCm * heightCm) / referenceHeightCm
        : lengthCm

    const lengthLine = scalesWithHeight
        ? `≈ ${Math.round(personLengthCm)} cm for someone ${heightCm} cm tall`
        : `≈ ${Math.round(personLengthCm)} cm, whatever the height`

    return [
        title,
        lengthLine,
        ...fibers.map(
            ({ name, minMps, maxMps }) =>
                `${name} · ${rangeText(minMps, maxMps)} m/s · ${rangeText(
                    msToTravel(personLengthCm, maxMps),
                    msToTravel(personLengthCm, minMps)
                )} ms`
        ),
    ]
}

function msToTravel(lengthCm: number, speedMps: number) {
    const msPerSecond = 1000
    const cmPerMeter = 100

    return Math.round((lengthCm / cmPerMeter / speedMps) * msPerSecond)
}

function rangeText(low: number, high: number) {
    return low === high ? `${low}` : `${low}–${high}`
}

const sideTexts: Record<LateralizedEdge['side'], string> = {
    ipsilateral: 'same side',
    contralateral: 'crosses midline',
    bilateral: 'both sides',
}

const roomForFullNames = 1

type Side = 'left' | 'right'

const sides: Side[] = ['left', 'right']

const sideNames: Record<Side, string> = { left: 'Left', right: 'Right' }

const dimmedOpacity = 0.25

function drawnGraphOf(flow: Flow, inputSides: Record<Side, boolean>) {
    const reached = reachedFromInputs(flow, inputSides)

    const opacityOf = (id: string, unreachedOpacity: number) => {
        const onSide = (side: Side) =>
            reached?.has(`${id}-${side}`) ? 1 : unreachedOpacity

        return { left: onSide('left'), right: onSide('right') }
    }

    return {
        nodes: flow.nodes.map((node) =>
            reached
                ? { ...node, opacity: opacityOf(node.id, dimmedOpacity) }
                : node
        ),
        edges: flow.edges.map(({ id, source, target, side }) =>
            reached
                ? { id, source, target, side, opacity: opacityOf(source, 0) }
                : { id, source, target, side }
        ),
    }
}

function reachedFromInputs(flow: Flow, inputSides: Record<Side, boolean>) {
    if (sides.every((side) => inputSides[side])) {
        return undefined
    }

    const connections = sidedConnectionsOf(flow.edges)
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

    return reached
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

let LateralFlowGraphComponent: React.FC<LateralFlowGraphProps> =
    LateralFlowGraph

export function setLateralFlowGraphComponent(
    component: React.FC<LateralFlowGraphProps>
) {
    LateralFlowGraphComponent = component
}
