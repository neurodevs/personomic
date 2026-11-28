import React from 'react'

import SignalFlowGraph, { Flow } from '../components/SignalFlowGraph'

export interface ModelsViewProps {
    model: Model
    onModelChange: (model: Model) => void
}

const ModelsView: React.FC<ModelsViewProps> = ({ model, onModelChange }) => {
    const { flow } = model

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
                    <SignalFlowGraph flow={flow} />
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
                </div>
            </section>
        </div>
    )
}

export default ModelsView

export interface Model {
    flow: Flow
}

export const emptyModel: Model = { flow: { nodes: [], edges: [] } }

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
                connection('ctCheek', 'sp5c', 'ipsilateral'),
                connection('ctForearm', 'spL1Cervical', 'ipsilateral'),
                connection('ctCalf', 'spL1Lumbosacral', 'ipsilateral'),
                connection('sp5c', 'vmpo', 'contralateral'),
                connection('spL1Cervical', 'vmpo', 'contralateral'),
                connection('spL1Lumbosacral', 'vmpo', 'contralateral'),
                connection('vmpo', 'postIC', 'ipsilateral'),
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
    side: Flow['edges'][number]['side']
) {
    return { id: `${source}-${target}`, source, target, side }
}
