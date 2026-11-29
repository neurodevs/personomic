import React, { useEffect, useId, useRef, useState } from 'react'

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
    const { flow, shownFlowKeys, heightCm, units } = model

    const [sections, setSections] = useState<FlowSection[]>()
    const [templatesError, setTemplatesError] = useState<string>()

    useEffect(() => {
        sendToOrchestrator<{ templates?: ListedFlowTemplate[] }>(
            { command: 'listFlowTemplates' },
            {
                onReply: ({ error, templates: listed = [] }) => {
                    setTemplatesError(error)
                    setSections(sectionsFrom(listed.map(flowTemplateFrom)))
                },
                onUnreachable: () => {
                    setTemplatesError(orchestratorUnreachableMessage)
                    setSections([])
                },
            }
        )
    }, [])

    const showFlows = (keys: string[]) =>
        onModelChange({
            ...model,
            flow: combineFlows(
                (sections ?? []).flatMap(({ flowsOf }) => flowsOf(keys))
            ),
            shownFlowKeys: keys,
        })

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
                    <FlowMenu
                        sections={sections ?? []}
                        shownKeys={shownFlowKeys}
                        onShow={showFlows}
                    />
                    {templatesError ? (
                        <p className="models__error" role="alert">
                            {templatesError}
                        </p>
                    ) : (
                        sections?.length === 0 && (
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

const FlowMenu: React.FC<FlowMenuProps> = ({ sections, shownKeys, onShow }) => {
    const [isOpen, setIsOpen] = useState(false)
    const menuRef = useRef<HTMLDivElement>(null)
    const buttonRef = useRef<HTMLButtonElement>(null)

    useEffect(() => {
        if (!isOpen) {
            return
        }

        const closeOnPressOutside = ({ target }: PointerEvent) => {
            if (!menuRef.current?.contains(target as Node)) {
                setIsOpen(false)
            }
        }

        const closeOnEscape = ({ key }: KeyboardEvent) => {
            if (key === 'Escape') {
                setIsOpen(false)
                buttonRef.current?.focus()
            }
        }

        document.addEventListener('pointerdown', closeOnPressOutside)
        document.addEventListener('keydown', closeOnEscape)

        return () => {
            document.removeEventListener('pointerdown', closeOnPressOutside)
            document.removeEventListener('keydown', closeOnEscape)
        }
    }, [isOpen])

    const choices = sections.flatMap((section) => section.choices)
    const shownNames = choices
        .filter(({ key }) => shownKeys.includes(key))
        .map(({ name }) => name)
    const canCombine = choices.length > 1 && shownNames.length > 0
    const label =
        shownNames.length > 1
            ? 'Multiple selected'
            : (shownNames[0] ?? 'Use a flow template…')

    return (
        <div ref={menuRef} className="models__menu">
            <button
                ref={buttonRef}
                type="button"
                className="models__menu-button"
                aria-label={`Flow template: ${label}`}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                disabled={sections.length === 0}
                onClick={() => setIsOpen((wasOpen) => !wasOpen)}
            >
                {label}
            </button>
            {isOpen && (
                <div
                    className="models__flows"
                    role="dialog"
                    aria-label="Flow templates"
                >
                    {sections.map((section) => (
                        <FlowSectionChoices
                            key={section.key}
                            section={section}
                            shownKeys={shownKeys}
                            canCombine={canCombine}
                            onShow={onShow}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

interface FlowMenuProps {
    sections: FlowSection[]
    shownKeys: string[]
    onShow: (keys: string[]) => void
}

const FlowSectionChoices: React.FC<FlowSectionChoicesProps> = ({
    section,
    shownKeys,
    canCombine,
    onShow,
}) => {
    const { name, choices } = section
    const headingId = useId()

    const rows = choices.map((choice) => {
        const isShown = shownKeys.includes(choice.key)

        return (
            <div key={choice.key} className="models__flow">
                <button
                    type="button"
                    className="models__flow-name"
                    aria-pressed={isShown}
                    onClick={() => onShow([choice.key])}
                >
                    {choice.name}
                </button>
                {canCombine && (
                    <button
                        type="button"
                        className="control-button"
                        aria-label={`${isShown ? 'Remove' : 'Add'} ${choice.name}`}
                        onClick={() =>
                            onShow(
                                isShown
                                    ? shownKeys.filter(
                                          (key) => key !== choice.key
                                      )
                                    : [...shownKeys, choice.key]
                            )
                        }
                    >
                        {isShown ? '−' : '+'}
                    </button>
                )}
            </div>
        )
    })

    return name !== undefined ? (
        <div
            className="models__subsection"
            role="group"
            aria-labelledby={headingId}
        >
            <span id={headingId} className="models__subsection-name">
                {name}
            </span>
            {rows}
        </div>
    ) : (
        <>{rows}</>
    )
}

interface FlowSectionChoicesProps {
    section: FlowSection
    shownKeys: string[]
    canCombine: boolean
    onShow: (keys: string[]) => void
}

export interface Model {
    flow: Flow
    shownFlowKeys: string[]
    heightCm: number
    units: Units
}

export const emptyModel: Model = {
    flow: { nodes: [], edges: [] },
    shownFlowKeys: [],
    heightCm: referenceHeightCm,
    units: 'metric',
}

interface FlowChoice {
    key: string
    name: string
}

interface FlowSection {
    key: string
    name?: string
    choices: FlowChoice[]
    flowsOf: (shownKeys: string[]) => Flow[]
}

interface FlowTemplate {
    fileName: string
    section?: string
    choices: FlowChoice[]
    flowOf: (shownKeys: string[]) => Flow
}

interface ListedFlowTemplate {
    fileName: string
    template: unknown
}

function flowTemplateFrom(listed: ListedFlowTemplate): FlowTemplate {
    const { fileName, template } = listed
    const contents = isPlainObject(template) ? template : {}
    const name = isText(contents.name) ? contents.name : fileName
    const flow = flowFrom(contents.flow)
    const parts = partsFrom(contents.flows, flow, fileName)
    const section = isText(contents.section) ? contents.section : undefined

    if (parts.length === 0) {
        return {
            fileName,
            section,
            choices: [{ key: fileName, name }],
            flowOf: () => flow,
        }
    }

    return {
        fileName,
        section: section ?? name,
        choices: parts,
        flowOf: (shownKeys) =>
            onlyStreams(
                parts
                    .filter(({ key }) => shownKeys.includes(key))
                    .map(({ stream }) => stream),
                flow
            ),
    }
}

function sectionsFrom(templates: FlowTemplate[]): FlowSection[] {
    const keyOf = ({ section, fileName }: FlowTemplate) =>
        section === undefined ? `file ${fileName}` : `section ${section}`

    return [...new Set(templates.map(keyOf))].map((key) => {
        const members = templates.filter((each) => keyOf(each) === key)

        return {
            key,
            name: members[0].section,
            choices: members.flatMap(({ choices }) => choices),
            flowsOf: (shownKeys) =>
                members
                    .filter(({ choices }) =>
                        choices.some((choice) => shownKeys.includes(choice.key))
                    )
                    .map(({ flowOf }) => flowOf(shownKeys)),
        }
    })
}

function combineFlows(flows: Flow[]): Flow {
    if (flows.length === 1) {
        return flows[0]
    }

    const leveled = flows.map(({ nodes }) =>
        nodes.map(({ level, group, ...node }) => ({
            ...node,
            group: level ?? group,
        }))
    )
    const nodes = withoutRepeats(leveled.flat())
    const groupOf = new Map(nodes.map(({ id, group }) => [id, group]))
    const groups = leveled
        .map((each) => [...new Set(each.map(({ group }) => group))])
        .reduce<(string | undefined)[]>(mergeOrders, levels)
    const order = groups.flatMap((group) =>
        leveled
            .map((each) =>
                each
                    .map(({ id }) => id)
                    .filter((id) => groupOf.get(id) === group)
            )
            .reduce<string[]>(mergeOrders, [])
    )

    return {
        nodes: order.map((id) => nodes.find((node) => node.id === id)!),
        edges: withoutRepeats(flows.flatMap(({ edges }) => edges)),
        ...(flows.length > 1 ? { parts: flows } : {}),
    }
}

const levels = [
    'Muscles',
    'Peripheral receptors',
    'Peripheral ganglia',
    'Motor neurons',
    'Spinal & brainstem relays',
    'Thalamus',
    'Basal ganglia & amygdala',
    'Sensory cortex',
    'Insular cortex',
    'Cingulate, prefrontal & motor cortex',
]

function mergeOrders<Item>(first: Item[], second: Item[]) {
    return second.reduceRight<Item[]>((merged, item, index) => {
        if (merged.includes(item)) {
            return merged
        }

        const isLast = index === second.length - 1
        const place = isLast ? merged.length : merged.indexOf(second[index + 1])

        return merged.toSpliced(place, 0, item)
    }, first)
}

function withoutRepeats<Item extends { id: string }>(items: Item[]) {
    return items.filter(
        ({ id }, index) => items.findIndex((item) => item.id === id) === index
    )
}

function partsFrom(contents: unknown, { edges }: Flow, fileName: string) {
    return arrayOf(contents)
        .filter(isPlainObject)
        .flatMap(({ name, stream }, index) =>
            isText(name) &&
            isText(stream) &&
            edges.some((edge) => streamsOf(edge).includes(stream))
                ? [{ key: `${fileName}/${index}`, name, stream }]
                : []
        )
}

function onlyStreams(streams: string[], { nodes, edges }: Flow): Flow {
    const kept = edges.filter((edge) =>
        streamsOf(edge).some((stream) => streams.includes(stream))
    )
    const connectedIds = new Set(
        kept.flatMap(({ source, target }) => [source, target])
    )

    return {
        nodes: nodes.filter(({ id }) => connectedIds.has(id)),
        edges: kept,
    }
}

function streamsOf({ stream }: Connection) {
    return stream === undefined ? [] : [stream].flat()
}

function flowFrom(contents: unknown): Flow {
    const { nodes, edges } = isPlainObject(contents) ? contents : {}

    return {
        nodes: arrayOf(nodes)
            .filter(isPlainObject)
            .filter(({ id, label, abbreviation }) =>
                [id, label, abbreviation].every(isText)
            )
            .map(
                ({
                    id,
                    label,
                    abbreviation,
                    group,
                    level,
                    site,
                    siteLabel,
                }) => ({
                    id: id as string,
                    label: label as string,
                    abbreviation: abbreviation as string,
                    ...(isText(group) ? { group } : {}),
                    ...(isText(level) ? { level } : {}),
                    ...(isText(site) ? { site } : {}),
                    ...(isText(siteLabel) ? { siteLabel } : {}),
                })
            ),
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
            ...(isStream(stream) ? { stream } : {}),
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

function isStream(value: unknown): value is Connection['stream'] {
    return isText(value) || (Array.isArray(value) && value.every(isText))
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
