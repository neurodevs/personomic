import '@xyflow/react/dist/style.css'

import {
    LateralFlowGraph,
    LateralFlowGraphProps,
    LateralizedEdge,
    SimpleNode,
} from '@neurodevs/react-connectivity-graphs/build/exports.js'
import React from 'react'

export interface SignalFlowGraphProps {
    flow: Flow
}

const SignalFlowGraph: React.FC<SignalFlowGraphProps> = ({ flow }) => {
    const { nodes, edges } = flow

    if (nodes.length === 0) {
        return null
    }

    return (
        <div className="signal-flow">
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

let LateralFlowGraphComponent: React.FC<LateralFlowGraphProps> =
    LateralFlowGraph

export function setLateralFlowGraphComponent(
    component: React.FC<LateralFlowGraphProps>
) {
    LateralFlowGraphComponent = component
}
