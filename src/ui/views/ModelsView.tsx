import React from 'react'

import SignalFlowGraph, {
    Connection,
    Fiber,
    Flow,
    referenceHeightCm,
} from '../components/SignalFlowGraph'

export interface ModelsViewProps {
    model: Model
    onModelChange: (model: Model) => void
}

const ModelsView: React.FC<ModelsViewProps> = ({ model, onModelChange }) => {
    const { flow, heightCm } = model

    const hasLengths = flow.edges.some(({ lengthCm }) => lengthCm !== undefined)

    const applyFlowTemplate = (id: TemplateId) =>
        onModelChange({ ...model, flow: flowTemplates[id].flow })

    return (
        <div className="models">
            <section className="models__section" aria-label="Signal flow">
                <h3 className="models__heading">Signal flow</h3>
                <p className="models__intro">
                    How a signal is thought to travel between structures,
                    mirrored on both sides. Each connection stays on its side,
                    crosses the midline, or reaches both sides. Turn off a side
                    to hide every signal that starts there, such as a touch on
                    that side of the body.
                </p>
                {flow.nodes.length === 0 ? (
                    <p className="models__empty">No structures yet.</p>
                ) : (
                    <SignalFlowGraph flow={flow} heightCm={heightCm} />
                )}
                <div className="models__actions">
                    <select
                        className="models__template"
                        aria-label="Flow template"
                        value=""
                        onChange={(choice) =>
                            applyFlowTemplate(choice.target.value as TemplateId)
                        }
                    >
                        <option value="">Use a flow template…</option>
                        {templateIds.map((id) => (
                            <option key={id} value={id}>
                                {flowTemplates[id].name}
                            </option>
                        ))}
                    </select>
                    {hasLengths && (
                        <>
                            <label className="models__height">
                                Height (cm)
                                <input
                                    type="number"
                                    min={1}
                                    value={heightCm}
                                    onChange={(change) =>
                                        onModelChange({
                                            ...model,
                                            heightCm:
                                                Number(change.target.value) ||
                                                referenceHeightCm,
                                        })
                                    }
                                />
                            </label>
                            <span className="models__hint">
                                Hover a connection for its estimated length and
                                conduction times
                            </span>
                        </>
                    )}
                </div>
            </section>
        </div>
    )
}

export default ModelsView

export interface Model {
    flow: Flow
    heightCm: number
}

export const emptyModel: Model = {
    flow: { nodes: [], edges: [] },
    heightCm: referenceHeightCm,
}

type TemplateId = 'cTactileAfferent'

const templateIds: TemplateId[] = ['cTactileAfferent']

const flowTemplates: Record<TemplateId, { name: string; flow: Flow }> = {
    cTactileAfferent: {
        name: 'C-tactile to posterior insula (I-INSULA)',
        flow: {
            nodes: [
                structure('ctCalf', 'C-tactile afferent, calf', 'CT (calf)'),
                structure(
                    'spL1Lumbosacral',
                    'Spinal lamina I, L5/S1',
                    'SpL1 (L5/S1)'
                ),
                structure(
                    'ctForearm',
                    'C-tactile afferent, forearm',
                    'CT (forearm)'
                ),
                structure(
                    'spL1Cervical',
                    'Spinal lamina I, C6/C7',
                    'SpL1 (C6/C7)'
                ),
                structure('ctCheek', 'C-tactile afferent, cheek', 'CT (cheek)'),
                structure('sp5c', 'Spinal trigeminal caudalis', 'Sp5C'),
                structure('vmpo', 'Ventromedial posterior thalamus', 'VMpo'),
                structure('postIC', 'Posterior insular cortex', 'post-IC'),
            ],
            edges: [
                connection('ctCheek', 'sp5c', 'ipsilateral', {
                    lengthCm: 12,
                    scalesWithHeight: false,
                    fibers: [cTactile()],
                }),
                connection('ctForearm', 'spL1Cervical', 'ipsilateral', {
                    lengthCm: 60,
                    scalesWithHeight: true,
                    fibers: [cTactile()],
                }),
                connection('ctCalf', 'spL1Lumbosacral', 'ipsilateral', {
                    lengthCm: 100,
                    scalesWithHeight: true,
                    fibers: [cTactile()],
                }),
                connection('sp5c', 'vmpo', 'contralateral', {
                    lengthCm: 10,
                    scalesWithHeight: false,
                    fibers: [laminaIProjection('Trigeminothalamic')],
                }),
                connection('spL1Cervical', 'vmpo', 'contralateral', {
                    lengthCm: 22,
                    scalesWithHeight: true,
                    fibers: [laminaIProjection('Spinothalamic')],
                }),
                connection('spL1Lumbosacral', 'vmpo', 'contralateral', {
                    lengthCm: 55,
                    scalesWithHeight: true,
                    fibers: [laminaIProjection('Spinothalamic')],
                }),
                connection('vmpo', 'postIC', 'ipsilateral', {
                    lengthCm: 3,
                    scalesWithHeight: false,
                    fibers: [thalamocortical()],
                }),
            ],
        },
    },
}

function structure(id: string, label: string, abbreviation: string) {
    return { id, label, abbreviation }
}

function connection(
    source: string,
    target: string,
    side: Connection['side'],
    details: Pick<Connection, 'lengthCm' | 'scalesWithHeight' | 'fibers'>
): Connection {
    return { id: `${source}-${target}`, source, target, side, ...details }
}

function cTactile(): Fiber {
    return { name: 'C-tactile (unmyelinated C)', minMps: 0.6, maxMps: 1.3 }
}

function laminaIProjection(tract: string): Fiber {
    return { name: `${tract} lamina I axons`, minMps: 3, maxMps: 30 }
}

function thalamocortical(): Fiber {
    return { name: 'Thalamocortical axons', minMps: 5, maxMps: 20 }
}
