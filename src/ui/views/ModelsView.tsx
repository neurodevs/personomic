import React, { useEffect, useState } from 'react'

import sendToOrchestrator, {
    orchestratorUnreachableMessage,
} from '../../functions/sendToOrchestrator'
import SignalFlowGraph, {
    Connection,
    Evidence,
    Fiber,
    Flow,
    hasLengths,
    referenceHeightCm,
    Units,
} from '../components/SignalFlowGraph'

export interface ModelsViewProps {
    model: Model
    onModelChange: (model: Model) => void
}

const ModelsView: React.FC<ModelsViewProps> = ({ model, onModelChange }) => {
    const { flow, heightCm, units } = model

    const [templates, setTemplates] = useState<FlowTemplate[]>()
    const [templatesError, setTemplatesError] = useState<string>()

    useEffect(() => {
        sendToOrchestrator<{ templates?: ListedFlowTemplate[] }>(
            { command: 'listFlowTemplates' },
            {
                onReply: ({ error, templates: listed = [] }) => {
                    setTemplatesError(error)
                    setTemplates(listed.map(flowTemplateFrom))
                },
                onUnreachable: () => {
                    setTemplatesError(orchestratorUnreachableMessage)
                    setTemplates([])
                },
            }
        )
    }, [])

    const applyFlowTemplate = (key: string) => {
        const chosen = templates
            ?.flatMap((template) => [template, ...template.parts])
            .find((each) => each.key === key)

        if (chosen) {
            onModelChange({ ...model, flow: chosen.flow })
        }
    }

    return (
        <div className="models">
            <section className="models__section" aria-label="Signal flow">
                <h3 className="models__heading">Signal flow</h3>
                <p className="models__intro">
                    How a signal is thought to travel between structures,
                    mirrored on both sides. Each connection stays on its side,
                    crosses the midline, or reaches both sides. In the graph's
                    settings, turn off a side to hide every signal that starts
                    there, such as a touch on that side of the body.
                </p>
                <div className="models__actions">
                    <select
                        className="models__template"
                        aria-label="Flow template"
                        value=""
                        onChange={(choice) =>
                            applyFlowTemplate(choice.target.value)
                        }
                    >
                        <option value="">Use a flow template…</option>
                        {(templates ?? []).map(({ key, name, parts }) =>
                            parts.length === 0 ? (
                                <option key={key} value={key}>
                                    {name}
                                </option>
                            ) : (
                                <optgroup key={key} label={name}>
                                    {parts.map((part) => (
                                        <option key={part.key} value={part.key}>
                                            {part.name}
                                        </option>
                                    ))}
                                    <option value={key}>Combined</option>
                                </optgroup>
                            )
                        )}
                    </select>
                    {templatesError ? (
                        <p className="models__error" role="alert">
                            {templatesError}
                        </p>
                    ) : (
                        templates?.length === 0 && (
                            <span className="models__hint">
                                Add flow templates as JSON files in
                                ~/Personomic/Models.
                            </span>
                        )
                    )}
                    {hasLengths(flow) && (
                        <span className="models__hint">
                            Hover a connection for its estimated length and
                            conduction times
                        </span>
                    )}
                </div>
                {flow.nodes.length === 0 ? (
                    <p className="models__empty">No structures yet.</p>
                ) : (
                    <SignalFlowGraph
                        flow={flow}
                        heightCm={heightCm}
                        units={units}
                        onUnitsChange={(next) =>
                            onModelChange({ ...model, units: next })
                        }
                        onHeightChange={(next) =>
                            onModelChange({ ...model, heightCm: next })
                        }
                    />
                )}
            </section>
        </div>
    )
}

export default ModelsView

export interface Model {
    flow: Flow
    heightCm: number
    units: Units
}

export const emptyModel: Model = {
    flow: { nodes: [], edges: [] },
    heightCm: referenceHeightCm,
    units: 'metric',
}

interface FlowChoice {
    key: string
    name: string
    flow: Flow
}

interface FlowTemplate extends FlowChoice {
    parts: FlowChoice[]
}

interface ListedFlowTemplate {
    fileName: string
    template: unknown
}

function flowTemplateFrom(listed: ListedFlowTemplate): FlowTemplate {
    const { fileName, template } = listed
    const { name, flow, flows } = isPlainObject(template) ? template : {}
    const combined = flowFrom(flow)

    return {
        key: fileName,
        name: typeof name === 'string' ? name : fileName,
        flow: combined,
        parts: partsFrom(flows, combined, fileName),
    }
}

function partsFrom(
    contents: unknown,
    combined: Flow,
    fileName: string
): FlowChoice[] {
    return arrayOf(contents)
        .filter(isPlainObject)
        .flatMap(({ name, stream }, index) =>
            isText(name) && isText(stream)
                ? [
                      {
                          key: `${fileName}/${index}`,
                          name,
                          flow: onlyStream(stream, combined),
                      },
                  ]
                : []
        )
        .filter(({ flow }) => flow.edges.length > 0)
}

function onlyStream(stream: string, { nodes, edges }: Flow): Flow {
    const kept = edges.filter((edge) => edge.stream === stream)
    const connectedIds = new Set(
        kept.flatMap(({ source, target }) => [source, target])
    )

    return {
        nodes: nodes.filter(({ id }) => connectedIds.has(id)),
        edges: kept,
    }
}

function flowFrom(contents: unknown): Flow {
    const { nodes, edges } = isPlainObject(contents) ? contents : {}

    return {
        nodes: arrayOf(nodes)
            .filter(isPlainObject)
            .filter(({ id, label, abbreviation }) =>
                [id, label, abbreviation].every(isText)
            )
            .map(({ id, label, abbreviation, group, site, siteLabel }) => ({
                id: id as string,
                label: label as string,
                abbreviation: abbreviation as string,
                ...(isText(group) ? { group } : {}),
                ...(isText(site) ? { site } : {}),
                ...(isText(siteLabel) ? { siteLabel } : {}),
            })),
        edges: arrayOf(edges).filter(isPlainObject).flatMap(connectionsFrom),
    }
}

function connectionsFrom(contents: Record<string, unknown>): Connection[] {
    const {
        id,
        source,
        target,
        side,
        lengthCm,
        lengthEvidence,
        scalesWithHeight,
        fibers,
        stream,
    } = contents

    if (![id, source, target].every(isText) || !isSide(side)) {
        return []
    }

    return [
        {
            id: id as string,
            source: source as string,
            target: target as string,
            side,
            ...(isText(stream) ? { stream } : {}),
            ...(isLength(lengthCm) ? { lengthCm } : {}),
            ...(Array.isArray(lengthEvidence)
                ? { lengthEvidence: evidenceFrom(lengthEvidence) }
                : {}),
            ...(typeof scalesWithHeight === 'boolean'
                ? { scalesWithHeight }
                : {}),
            ...(Array.isArray(fibers)
                ? { fibers: fibers.filter(isPlainObject).flatMap(fibersFrom) }
                : {}),
        },
    ]
}

function fibersFrom(contents: Record<string, unknown>): Fiber[] {
    const { name, isMyelinated, minMps, maxMps, speedEvidence } = contents

    return isText(name) &&
        typeof isMyelinated === 'boolean' &&
        typeof minMps === 'number' &&
        typeof maxMps === 'number'
        ? [
              {
                  name,
                  isMyelinated,
                  minMps,
                  maxMps,
                  ...(Array.isArray(speedEvidence)
                      ? { speedEvidence: evidenceFrom(speedEvidence) }
                      : {}),
              },
          ]
        : []
}

function evidenceFrom(contents: unknown[]): Evidence[] {
    return contents.filter(isPlainObject).flatMap((item) => {
        const { citation, basis, verified } = item

        if (!isText(citation) || !isBasis(basis)) {
            return []
        }

        const optionalTexts = Object.fromEntries(
            (['doi', 'url', 'species', 'method', 'note'] as const)
                .filter((key) => isText(item[key]))
                .map((key) => [key, item[key]])
        )

        return [
            {
                citation,
                ...optionalTexts,
                basis,
                ...(isVerified(verified) ? { verified } : {}),
            },
        ]
    })
}

function isLength(value: unknown): value is Connection['lengthCm'] {
    return (
        typeof value === 'number' ||
        (isPlainObject(value) &&
            typeof value.left === 'number' &&
            typeof value.right === 'number')
    )
}

function isBasis(value: unknown): value is Evidence['basis'] {
    return value === 'measured' || value === 'derived' || value === 'estimated'
}

function isVerified(value: unknown): value is Evidence['verified'] {
    return (
        value === 'full text' || value === 'abstract' || value === 'secondary'
    )
}

function isSide(value: unknown): value is Connection['side'] {
    return (
        value === 'ipsilateral' ||
        value === 'contralateral' ||
        value === 'bilateral'
    )
}

function isText(value: unknown): value is string {
    return typeof value === 'string'
}

function arrayOf(value: unknown) {
    return Array.isArray(value) ? (value as unknown[]) : []
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}
