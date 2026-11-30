import '@xyflow/react/dist/style.css'

import {
    LateralFlowGraph,
    LateralFlowGraphProps,
    LateralizedEdge,
    SimpleNode,
} from '@neurodevs/react-connectivity-graphs/build/exports.js'
import { Edge } from '@xyflow/react'
import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { SettingsIcon } from './DevicePanel'
import ExpandControls, { useExpandLevels } from './ExpandControls'

export interface SignalFlowGraphProps {
    flow: Flow
    heightCm?: number
    units?: Units
    onUnitsChange?: (units: Units) => void
    onHeightChange?: (heightCm: number) => void
}

const SignalFlowGraph: React.FC<SignalFlowGraphProps> = ({
    flow,
    heightCm = referenceHeightCm,
    units = 'metric',
    onUnitsChange,
    onHeightChange,
}) => {
    const { nodes, edges } = flow

    const unitsName = useId()
    const [areSettingsOpen, setAreSettingsOpen] = useState(false)

    const cardRef = useRef<HTMLDivElement>(null)
    const [inputSides, setInputSides] = useState<Record<Side, boolean>>({
        left: true,
        right: true,
    })
    const [hiddenStarts, setHiddenStarts] = useState<Set<string>>(new Set())
    const [showsGroups, setShowsGroups] = useState(false)
    const hasGroups = nodes.some(({ group }) => group !== undefined)
    const [showsReciprocals, setShowsReciprocals] = useState(true)
    const hasReciprocals = edges.some(
        (connection) => oneWaySideOf(connection, edges) !== connection.side
    )
    const shownFlow = useMemo(
        () => (showsReciprocals ? flow : withoutReciprocals(flow)),
        [flow, showsReciprocals]
    )
    const [collapsedGroups, setCollapsedGroups] = useState<string[]>([])
    const collapsibleGroups = groupsOfSeveral(shownFlow)
    const [hovered, setHovered] = useState<HoveredConnection>()

    const drawn = useMemo(
        () => drawnGraphOf(shownFlow, inputSides, hiddenStarts),
        [shownFlow, inputSides, hiddenStarts]
    )

    const toggleStart = (id: string) =>
        setHiddenStarts((previous) => {
            const next = new Set(previous)
            next[next.has(id) ? 'delete' : 'add'](id)
            return next
        })

    const toggleGroup = (group: string) =>
        setCollapsedGroups((previous) =>
            previous.includes(group)
                ? previous.filter((each) => each !== group)
                : [...previous, group]
        )

    if (nodes.length === 0) {
        return null
    }

    const hoveredConnections = (hovered?.connectionIds ?? []).flatMap(
        (connectionId) => edges.find(({ id }) => id === connectionId) ?? []
    )
    const [hoveredConnection] = hoveredConnections

    const showHoveredConnection: LateralFlowGraphProps['onEdgeMouseEnter'] = (
        event,
        edge
    ) => {
        const card = cardRef.current?.getBoundingClientRect()

        const { mergedEdgeIds: drawnIds = [edge.id] } = edge as MergeableEdge
        const x = event.clientX - (card?.left ?? 0)

        setHovered({
            connectionIds: drawnIds.map(connectionIdOf),
            targetSide: targetSideOf(drawnIds[0]),
            x,
            y: event.clientY - (card?.top ?? 0),
            opensLeftward: !!card?.width && x > card.width / 2,
        })
    }

    return (
        <>
            <div className="signal-flow" ref={cardRef}>
                <button
                    type="button"
                    className="signal-flow__settings-button"
                    aria-label="Graph settings"
                    aria-expanded={areSettingsOpen}
                    title="Settings"
                    onClick={() => setAreSettingsOpen((wasOpen) => !wasOpen)}
                >
                    <SettingsIcon />
                </button>
                {areSettingsOpen && (
                    <div className="signal-flow__settings">
                        <fieldset className="signal-flow__setting">
                            <legend>Show signals that start on the</legend>
                            {sides.map((side) => (
                                <label
                                    key={side}
                                    className="signal-flow__choice"
                                >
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
                        <fieldset className="signal-flow__setting">
                            <legend>Show signals that start at</legend>
                            {startLinesOf(shownFlow).map(({ site, starts }) => (
                                <div
                                    key={site ?? starts[0].id}
                                    className="signal-flow__start-line"
                                >
                                    {site && (
                                        <span className="signal-flow__start-site">
                                            {site}
                                        </span>
                                    )}
                                    {starts.map((start) => (
                                        <label
                                            key={start.id}
                                            className="signal-flow__choice"
                                        >
                                            <input
                                                type="checkbox"
                                                aria-label={
                                                    site
                                                        ? `${start.siteLabel ?? start.label}, ${site}`
                                                        : undefined
                                                }
                                                checked={
                                                    !hiddenStarts.has(start.id)
                                                }
                                                onChange={() =>
                                                    toggleStart(start.id)
                                                }
                                            />
                                            {site
                                                ? (start.siteLabel ??
                                                  start.label)
                                                : start.label}
                                        </label>
                                    ))}
                                </div>
                            ))}
                        </fieldset>
                        {collapsibleGroups.length > 0 && (
                            <fieldset className="signal-flow__setting signal-flow__setting--stacked">
                                <legend>Show each structure in</legend>
                                {collapsibleGroups.map((group) => (
                                    <label
                                        key={group}
                                        className="signal-flow__choice"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={
                                                !collapsedGroups.includes(group)
                                            }
                                            onChange={() => toggleGroup(group)}
                                        />
                                        {group}
                                    </label>
                                ))}
                            </fieldset>
                        )}
                        {hasGroups && (
                            <label className="signal-flow__choice signal-flow__setting">
                                <input
                                    type="checkbox"
                                    checked={showsGroups}
                                    onChange={() =>
                                        setShowsGroups((wasShown) => !wasShown)
                                    }
                                />
                                Show groups
                            </label>
                        )}
                        {hasReciprocals && (
                            <label className="signal-flow__choice signal-flow__setting">
                                <input
                                    type="checkbox"
                                    checked={showsReciprocals}
                                    onChange={() =>
                                        setShowsReciprocals(
                                            (wereShown) => !wereShown
                                        )
                                    }
                                />
                                Show reciprocal connections
                            </label>
                        )}
                        {hasLengths(flow) && (
                            <div
                                role="radiogroup"
                                aria-labelledby={`${unitsName}-label`}
                                className="signal-flow__setting"
                            >
                                <span
                                    id={`${unitsName}-label`}
                                    className="signal-flow__setting-name"
                                >
                                    Units
                                </span>
                                {allUnits.map((option) => (
                                    <label
                                        key={option}
                                        className="signal-flow__choice"
                                    >
                                        <input
                                            type="radio"
                                            name={unitsName}
                                            checked={units === option}
                                            onChange={() =>
                                                onUnitsChange?.(option)
                                            }
                                        />
                                        {unitNames[option]}
                                    </label>
                                ))}
                            </div>
                        )}
                        {hasLengths(flow) && (
                            <div className="signal-flow__setting">
                                <span className="signal-flow__setting-name">
                                    Height
                                </span>
                                <HeightFields
                                    heightCm={heightCm}
                                    units={units}
                                    onChange={(next) =>
                                        onHeightChange?.(
                                            next > 0 ? next : referenceHeightCm
                                        )
                                    }
                                />
                            </div>
                        )}
                    </div>
                )}
                <LateralFlowGraphComponent
                    nodes={drawn.nodes}
                    edges={drawn.edges}
                    showsGroups={showsGroups}
                    collapsedGroups={collapsedGroups}
                    onEdgeMouseEnter={showHoveredConnection}
                    onEdgeMouseLeave={() => setHovered(undefined)}
                />
                {hovered && hoveredConnection && (
                    <ConnectionTooltip hovered={hovered}>
                        {hoveredConnections.length > 1 ? (
                            <MergedConnections
                                connections={hoveredConnections}
                                nodes={nodes}
                            />
                        ) : (
                            <ConnectionDetails
                                details={detailsOf(
                                    {
                                        connection: hoveredConnection,
                                        targetSide: hovered.targetSide,
                                    },
                                    nodes,
                                    heightCm,
                                    units
                                )}
                            />
                        )}
                    </ConnectionTooltip>
                )}
            </div>
            {hasLengths(flow) && (
                <ConductionTable
                    flow={shownFlow}
                    hiddenStarts={hiddenStarts}
                    heightCm={heightCm}
                    units={units}
                />
            )}
        </>
    )
}

export default SignalFlowGraph

const HeightFields: React.FC<HeightFieldsProps> = ({
    heightCm,
    units,
    onChange,
}) => {
    if (units === 'metric') {
        return (
            <label className="signal-flow__height">
                <input
                    type="number"
                    min={1}
                    aria-label="Height (cm)"
                    value={Math.round(heightCm)}
                    onChange={(change) => onChange(Number(change.target.value))}
                />
                cm
            </label>
        )
    }

    const { feet, inches } = feetAndInchesOf(heightCm)

    return (
        <span className="signal-flow__height">
            <input
                type="number"
                min={0}
                aria-label="Height (ft)"
                value={feet}
                onChange={(change) =>
                    onChange(
                        cmFromFeetAndInches(Number(change.target.value), inches)
                    )
                }
            />
            ft
            <input
                type="number"
                min={0}
                aria-label="Height (in)"
                value={inches}
                onChange={(change) =>
                    onChange(
                        cmFromFeetAndInches(feet, Number(change.target.value))
                    )
                }
            />
            in
        </span>
    )
}

interface HeightFieldsProps {
    heightCm: number
    units: Units
    onChange: (heightCm: number) => void
}

const ConductionTable: React.FC<ConductionTableProps> = ({
    flow,
    hiddenStarts,
    heightCm,
    units,
}) => {
    const { nodes } = flow
    const abbreviationOf = (id: string) =>
        nodes.find((node) => node.id === id)?.abbreviation ?? id
    const labelOf = (id: string) =>
        nodes.find((node) => node.id === id)?.label ?? id
    const connectionNameOf = ({ source, target }: Connection) =>
        `${abbreviationOf(source)} → ${abbreviationOf(target)}`
    const columnCount = 6
    const titleId = useId()

    const startingRoutes = startingRoutesOf(flow).filter(
        ({ input }) => !hiddenStarts.has(input)
    )
    const startGroups = startGroupsOf(startingRoutes, nodes)
    const routeKeysUnder = (parentKey: string, routes: Route[]) =>
        routes.length > 1
            ? routes.map((_, routeIndex) => `${parentKey}/${routeIndex}`)
            : []
    const { controls, toggleOf } = useExpandLevels(
        [
            startGroups.map(({ key }) => key),
            startGroups.flatMap(({ key, stream, starts }) =>
                stream
                    ? starts.map(({ input }) => `${key}/${input}`)
                    : routeKeysUnder(key, starts[0].routes)
            ),
            startGroups.flatMap(({ key, stream, starts }) =>
                stream
                    ? starts.flatMap(({ input, routes }) =>
                          routeKeysUnder(`${key}/${input}`, routes)
                      )
                    : []
            ),
        ].filter((level) => level.length > 0)
    )

    const sideSuffixOf = (connection: Connection, side?: Side) =>
        side && hasSideLengths(connection) ? `, ${sideOf(side)}` : ''

    const lengthInfoOf = (
        connection: Connection,
        heightCm: number,
        units: Units,
        side?: Side
    ): InfoDetails => ({
        title: `Length of ${connectionNameOf(connection)}${sideSuffixOf(connection, side)}`,
        rows: [
            ['Estimate', lengthEstimateOf(connection, heightCm, units, side)],
        ],
        evidence: connection.lengthEvidence ?? [],
    })

    const timeInfoOf = (
        connection: Connection,
        fiber: Fiber,
        lengthCm: number,
        units: Units
    ): InfoDetails => {
        const averageMps = averageMpsOf(fiber)

        return {
            title: `Time along ${connectionNameOf(connection)}`,
            rows: [
                [
                    'Worked out',
                    `${lengthText(lengthCm, units)} ÷ ${speedText(averageMps, units)} = ${timeText(msToTravel(lengthCm, averageMps))}`,
                ],
                ['Length basis', basesOf(connection.lengthEvidence)],
                ['Speed basis', basesOf(fiber.speedEvidence)],
            ],
        }
    }

    const rowView = (
        {
            connection,
            side,
            fiber,
            fiberIndex,
            fiberCount,
            lengthCm,
            timeMs,
            arrivalMs,
        }: RouteRow,
        key: string,
        { indentPx, guides }: RowLayout
    ) => (
        <tr key={`${key}-${connection.id}-${side ?? 'both'}-${fiberIndex}`}>
            {fiberIndex === 0 && (
                <td
                    rowSpan={fiberCount}
                    className="conduction__connection"
                    style={{
                        paddingLeft: `${indentPx}px`,
                        ...guideStyleOf(guides),
                    }}
                >
                    {connectionNameOf(connection)}
                    {connection.side !== 'ipsilateral' && (
                        <>
                            {' '}
                            <span className="conduction__tag">
                                {sideTexts[connection.side]}
                            </span>
                        </>
                    )}
                </td>
            )}
            <td className="conduction__fiber">
                {fiber ? (
                    <>
                        {fiber.name}{' '}
                        <span
                            className={`conduction__tag conduction__tag--${fiber.isMyelinated ? 'myelinated' : 'unmyelinated'}`}
                        >
                            {myelinationOf(fiber).toLowerCase()}
                        </span>
                    </>
                ) : (
                    notShown
                )}
            </td>
            <td className="conduction__number">
                {fiber ? (
                    <>
                        {speedText(averageMpsOf(fiber), units)}
                        <InfoBubble
                            label={`About the ${connectionNameOf(connection)} ${fiber.name} speed`}
                            details={speedInfoOf(fiber, units)}
                        />
                    </>
                ) : (
                    notShown
                )}
            </td>
            {fiberIndex === 0 && (
                <td rowSpan={fiberCount} className="conduction__number">
                    {lengthCm === undefined ? (
                        notShown
                    ) : (
                        <>
                            {lengthText(lengthCm, units)}
                            <InfoBubble
                                label={`About the ${connectionNameOf(connection)} length${sideSuffixOf(connection, side)}`}
                                details={lengthInfoOf(
                                    connection,
                                    heightCm,
                                    units,
                                    side
                                )}
                            />
                        </>
                    )}
                </td>
            )}
            <td className="conduction__number">
                {timeText(timeMs)}
                {fiber && lengthCm !== undefined && (
                    <InfoBubble
                        label={`About the ${connectionNameOf(connection)} ${fiber.name} time`}
                        details={timeInfoOf(connection, fiber, lengthCm, units)}
                    />
                )}
            </td>
            <td className="conduction__number conduction__arrival">
                {timeText(arrivalMs)}
            </td>
        </tr>
    )

    const headingRowView = ({
        key,
        className,
        toggle,
        label,
        totals,
        guides,
        arrowPx,
        isSpaced,
    }: {
        key: string
        guides: Guide[]
        arrowPx: number
        isSpaced: boolean
        className: string
        toggle: { isOpen: boolean; onToggle: () => void }
        label: string
        totals?: RouteTotal[]
    }) => {
        const showsTotals = !toggle.isOpen && totals !== undefined
        const footTopPx =
            (className === 'conduction__site'
                ? siteMiddleTopPx
                : routeMiddleTopPx) + (isSpaced ? spaceAboveHeadingPx : 0)
        const totalCell = (textOf: (total: RouteTotal) => string) => (
            <td className="conduction__number">
                {totals?.map((total) =>
                    total.side ? (
                        <span
                            key={total.side}
                            className="conduction__side-total"
                        >
                            {`${sideNames[total.side]} ${textOf(total)}`}
                        </span>
                    ) : (
                        textOf(total)
                    )
                )}
            </td>
        )

        return (
            <tr
                key={key}
                className={
                    isSpaced
                        ? 'conduction__heading conduction__spaced'
                        : 'conduction__heading'
                }
            >
                <th
                    colSpan={showsTotals ? 3 : columnCount}
                    scope="colgroup"
                    className={className}
                    style={{
                        ...(toggle.isOpen
                            ? guideStyleOf(passingThrough(guides), {
                                  openArrowPx: arrowPx,
                              })
                            : guideStyleOf(guides, { footTopPx })),
                    }}
                >
                    <button
                        type="button"
                        className="conduction__toggle"
                        aria-expanded={toggle.isOpen}
                        onClick={toggle.onToggle}
                    >
                        {label}
                    </button>
                </th>
                {showsTotals && (
                    <>
                        {totalCell(({ lengthCm }) =>
                            lengthText(lengthCm, units)
                        )}
                        {totalCell(({ timeMs }) => timeText(timeMs))}
                        <td />
                    </>
                )}
            </tr>
        )
    }

    const totalView = (
        route: Route,
        rows: RouteRow[],
        key: string,
        { indentPx, guides }: RowLayout
    ) =>
        canTotal(route, rows) && (
            <tr key={`${key}-total`} className="conduction__total">
                <th
                    colSpan={3}
                    scope="row"
                    style={{
                        paddingLeft: `${indentPx}px`,
                        ...guideStyleOf(guides, {
                            footTopPx: totalMiddleTopPx,
                        }),
                    }}
                >
                    Total
                </th>
                <td className="conduction__number">
                    {lengthText(
                        sumOf(rows.map(({ lengthCm }) => lengthCm)),
                        units
                    )}
                </td>
                <td className="conduction__number">
                    {timeText(sumOf(rows.map(({ timeMs }) => timeMs)))}
                </td>
                <td />
            </tr>
        )

    const singleRouteTotalsOf = (routes: Route[]) =>
        routes.length === 1 ? routeTotalsOf(routes[0], heightCm) : undefined

    const rowsWithTotalView = (
        route: Route,
        rows: RouteRow[],
        key: string,
        { indentPx, guides, rowsBefore = [] }: RowLayout
    ) => {
        const through = { indentPx, guides: passingThrough(guides) }
        const last = { indentPx, guides }
        const endsWithTotal = canTotal(route, [...rowsBefore, ...rows])
        const lastConnection = rows.at(-1)?.connection

        return [
            ...rows.map((row) =>
                rowView(
                    row,
                    key,
                    !endsWithTotal && row.connection === lastConnection
                        ? last
                        : through
                )
            ),
            totalView(route, [...rowsBefore, ...rows], key, last),
        ]
    }

    const routesView = (
        routes: Route[],
        parentKey: string,
        isNested: boolean,
        guides: Guide[]
    ) =>
        routes.flatMap((route, routeIndex) => {
            const { shared, branches } = routePartsOf(route, heightCm)
            const hasHeading = routes.length > 1
            const key = `${parentKey}/${routeIndex}`
            const routeToggle = toggleOf(key)
            const isRouteOpen = !hasHeading || routeToggle.isOpen
            const indentPx =
                (isNested ? siteLabelIndentPx : startLabelIndentPx) +
                (hasHeading ? headingStepPx : 0)
            const arrowPx = isNested ? nestedRouteArrowPx : routeArrowPx
            const routeGuides =
                routeIndex === routes.length - 1
                    ? guides
                    : passingThrough(guides)
            const rowGuides = hasHeading
                ? [...routeGuides, { px: arrowPx, ends: true }]
                : routeGuides
            const throughLayout = {
                indentPx,
                guides: passingThrough(rowGuides),
            }

            return [
                hasHeading &&
                    headingRowView({
                        key: `${key}-to`,
                        guides: routeGuides,
                        arrowPx,
                        isSpaced:
                            routeIndex > 0 &&
                            toggleOf(`${parentKey}/${routeIndex - 1}`).isOpen,
                        className: isNested
                            ? 'conduction__route conduction__route--nested'
                            : 'conduction__route',
                        toggle: routeToggle,
                        label: routeHeadingOf(route, labelOf, abbreviationOf),
                        totals: routeTotalsOf(route, heightCm),
                    }),
                ...(!isRouteOpen
                    ? []
                    : branches
                      ? [
                            ...shared.map((row) =>
                                rowView(row, key, throughLayout)
                            ),
                            ...branches.flatMap(({ side, rows }, sideIndex) => [
                                <tr key={`${key}-${side}`}>
                                    <th
                                        colSpan={columnCount}
                                        scope="colgroup"
                                        className="conduction__side"
                                        style={{
                                            ...guideStyleOf(
                                                throughLayout.guides
                                            ),
                                        }}
                                    >
                                        {`${sideNames[side]} side`}
                                    </th>
                                </tr>,
                                ...rowsWithTotalView(
                                    route,
                                    rows,
                                    `${key}-${side}`,
                                    {
                                        indentPx,
                                        guides:
                                            sideIndex === branches.length - 1
                                                ? rowGuides
                                                : throughLayout.guides,
                                        rowsBefore: shared,
                                    }
                                ),
                            ]),
                        ]
                      : rowsWithTotalView(route, shared, key, {
                            indentPx,
                            guides: rowGuides,
                        })),
            ]
        })

    return (
        <div className="conduction">
            <div className="conduction__header">
                <div id={titleId} className="conduction__caption">
                    Conduction estimates
                    <span className="conduction__note">
                        {` for someone ${heightText(heightCm, units)} tall · time = length ÷ average speed · arrival = time since the start`}
                    </span>
                </div>
                <div className="conduction__controls">
                    <ExpandControls {...controls} />
                </div>
            </div>
            <table className="conduction__table" aria-labelledby={titleId}>
                <thead>
                    <tr>
                        <th>Connection</th>
                        <th>Fiber</th>
                        <th className="conduction__number">Speed</th>
                        <th className="conduction__number">Length</th>
                        <th className="conduction__number">Time</th>
                        <th className="conduction__number">Arrival</th>
                    </tr>
                </thead>
                {startGroups.map((group, groupIndex) => {
                    const groupToggle = toggleOf(group.key)
                    const isSpaced =
                        groupIndex > 0 &&
                        toggleOf(startGroups[groupIndex - 1].key).isOpen

                    if (!group.stream) {
                        const [{ input, routes }] = group.starts

                        return (
                            <tbody
                                key={group.key}
                                className="conduction__group"
                            >
                                {headingRowView({
                                    key: 'start',
                                    guides: [],
                                    arrowPx: startArrowPx,
                                    isSpaced,
                                    className: 'conduction__start',
                                    toggle: groupToggle,
                                    label: labelOf(input),
                                    totals: singleRouteTotalsOf(routes),
                                })}
                                {groupToggle.isOpen &&
                                    routesView(routes, input, false, [
                                        { px: startArrowPx, ends: true },
                                    ])}
                            </tbody>
                        )
                    }

                    return (
                        <tbody key={group.key} className="conduction__group">
                            {headingRowView({
                                key: 'stream',
                                guides: [],
                                arrowPx: startArrowPx,
                                isSpaced,
                                className: 'conduction__start',
                                toggle: groupToggle,
                                label: group.stream,
                            })}
                            {groupToggle.isOpen &&
                                group.starts.flatMap(
                                    ({ input, routes }, siteIndex) => {
                                        const streamGuide = {
                                            px: startArrowPx,
                                            ends:
                                                siteIndex ===
                                                group.starts.length - 1,
                                        }
                                        const previous =
                                            group.starts[siteIndex - 1]
                                        const siteKey = `${group.key}/${input}`
                                        const siteToggle = toggleOf(siteKey)

                                        return [
                                            headingRowView({
                                                key: siteKey,
                                                guides: [streamGuide],
                                                isSpaced:
                                                    siteIndex > 0 &&
                                                    toggleOf(
                                                        `${group.key}/${previous.input}`
                                                    ).isOpen,
                                                arrowPx: siteArrowPx,
                                                className: 'conduction__site',
                                                toggle: siteToggle,
                                                label:
                                                    routes.length === 1
                                                        ? `${abbreviationOf(input)} → ${abbreviationOf(routes[0].terminal)}`
                                                        : abbreviationOf(input),
                                                totals: singleRouteTotalsOf(
                                                    routes
                                                ),
                                            }),
                                            ...(siteToggle.isOpen
                                                ? routesView(
                                                      routes,
                                                      siteKey,
                                                      true,
                                                      [
                                                          streamGuide,
                                                          {
                                                              px: siteArrowPx,
                                                              ends: true,
                                                          },
                                                      ]
                                                  )
                                                : []),
                                        ]
                                    }
                                )}
                        </tbody>
                    )
                })}
            </table>
        </div>
    )
}

interface ConductionTableProps {
    flow: Flow
    hiddenStarts: Set<string>
    heightCm: number
    units: Units
}

const notShown = '—'

const startLabelIndentPx = 36
const headingStepPx = 16
const siteLabelIndentPx = startLabelIndentPx + headingStepPx
const startArrowPx = 23
const siteArrowPx = startArrowPx + headingStepPx
const routeArrowPx = siteArrowPx
const nestedRouteArrowPx = siteArrowPx + headingStepPx
const startArrowTipAboveRowBottomPx = 10
const nestedArrowTipAboveRowBottomPx = 8

function passingThrough(guides: Guide[]) {
    return guides.map(({ px }) => ({ px, ends: false }))
}

function guideStyleOf(
    guides: Guide[],
    { openArrowPx, footTopPx }: GuideRow = {}
): GuideStyle {
    const lines = guides.flatMap((guide) => guideLinesOf(guide, footTopPx))

    if (openArrowPx !== undefined) {
        const tipPx =
            openArrowPx === startArrowPx
                ? startArrowTipAboveRowBottomPx
                : nestedArrowTipAboveRowBottomPx

        lines.push({
            image: dashedLine,
            size: `1px ${tipPx}px`,
            position: `${openArrowPx}px 100%`,
        })
    }

    if (lines.length === 0) {
        return {}
    }

    const style: GuideStyle = {
        '--guide-images': lines.map(({ image }) => image).join(', '),
        '--guide-sizes': lines.map(({ size }) => size).join(', '),
        '--guide-positions': lines.map(({ position }) => position).join(', '),
    }

    return style
}

type GuideStyle = Partial<Record<`--guide-${string}`, string>>

interface RowLayout {
    indentPx: number
    guides: Guide[]
    rowsBefore?: RouteRow[]
}

interface Guide {
    px: number
    ends: boolean
}

interface GuideRow {
    openArrowPx?: number
    footTopPx?: number
}

function guideLinesOf({ px, ends }: Guide, footTopPx?: number) {
    if (!ends) {
        return [
            { image: dashedLine, size: '1px 100%', position: `${px}px 0px` },
        ]
    }

    const { lineHeight, capTop, footTop } = footPlacementOf(footTopPx)

    return [
        {
            image: dashedLine,
            size: `1px ${lineHeight}`,
            position: `${px}px 0px`,
        },
        {
            image: solidLine,
            size: `1px ${capHeightPx}px`,
            position: `${px}px ${capTop}`,
        },
        {
            image: solidLine,
            size: `7px ${footThicknessPx}px`,
            position: `${px}px ${footTop}`,
        },
    ]
}

function footPlacementOf(footTopPx?: number) {
    if (footTopPx === undefined) {
        return footPlacementAtRowCenter
    }

    const capTop = `${footTopPx - capHeightPx}px`

    return { lineHeight: capTop, capTop, footTop: `${footTopPx}px` }
}

const footThicknessPx = 1
const capHeightPx = 3

const footPlacementAtRowCenter = {
    lineHeight: `calc(50% - ${footThicknessPx / 2 + capHeightPx}px)`,
    capTop: `calc(50% - ${(footThicknessPx + capHeightPx) / 2}px)`,
    footTop: '50%',
}

const totalMiddleTopPx = 15
const siteMiddleTopPx = 17
const routeMiddleTopPx = 16
const spaceAboveHeadingPx = 12

const solidLine = 'linear-gradient(var(--border-strong), var(--border-strong))'

const dashedLine =
    'repeating-linear-gradient(to bottom, var(--border-strong) 0 3px, transparent 3px 6px)'

function lengthEstimateOf(
    connection: Connection,
    heightCm: number,
    units: Units,
    side?: Side
) {
    const personLengthCm = personLengthCmOf(connection, heightCm, side) ?? 0
    const referenceLengthCm = referenceLengthCmOf(connection, side) ?? 0

    return connection.scalesWithHeight
        ? `≈ ${lengthText(personLengthCm, units)}, scaled to ${heightText(heightCm, units)} tall from ${lengthText(referenceLengthCm, units)} at ${heightText(referenceHeightCm, units)}`
        : `≈ ${lengthText(personLengthCm, units)}, same at any height`
}

function speedInfoOf(fiber: Fiber, units: Units): InfoDetails {
    return {
        title: `Speed of ${fiber.name}`,
        rows: [['Estimate', speedDetailOf(fiber, units)]],
        evidence: fiber.speedEvidence ?? [],
    }
}

function basesOf(evidence: Evidence[] = []) {
    const bases = [...new Set(evidence.map(basisOf))]

    return bases.length > 0 ? bases.join('; ') : 'none recorded'
}

function basisOf({ species, basis }: Evidence) {
    const summary = species ? `${species} · ${basis}` : basis

    return summary.charAt(0).toUpperCase() + summary.slice(1)
}

interface InfoDetails {
    title: string
    rows: [string, string][]
    evidence?: Evidence[]
}

const InfoEvidence: React.FC<{ evidence?: Evidence[] }> = ({ evidence }) => {
    if (!evidence) {
        return null
    }

    if (evidence.length === 0) {
        return <InfoRow name="Source">none recorded in the model</InfoRow>
    }

    return (
        <>
            {evidence.map((item, index) => (
                <React.Fragment key={index}>
                    <InfoRow name="Evidence" startsGroup>
                        {[basisOf(item), item.method]
                            .filter(Boolean)
                            .join(' · ')}
                    </InfoRow>
                    <InfoRow name="Source">
                        {item.url ? (
                            <a href={item.url} target="_blank" rel="noreferrer">
                                {item.citation}
                            </a>
                        ) : (
                            item.citation
                        )}
                        {item.doi && ` · doi:${item.doi}`}
                    </InfoRow>
                    {item.note && <InfoRow name="Note">{item.note}</InfoRow>}
                    {item.verified && item.verified !== 'full text' && (
                        <InfoRow name="Checked">
                            {checkedTexts[item.verified]}
                        </InfoRow>
                    )}
                </React.Fragment>
            ))}
        </>
    )
}

const checkedTexts: Record<'abstract' | 'secondary', string> = {
    abstract: 'abstract only',
    secondary: 'secondary source only',
}

const InfoRow: React.FC<{
    name: string
    startsGroup?: boolean
    children: React.ReactNode
}> = ({ name, startsGroup, children }) => (
    <div
        className={
            startsGroup
                ? 'signal-flow__tooltip-row signal-flow__tooltip-row--fiber'
                : 'signal-flow__tooltip-row'
        }
    >
        <dt>{name}</dt>
        <dd>{children}</dd>
    </div>
)

const InfoBubble: React.FC<InfoBubbleProps> = ({ label, details }) => {
    const bubbleId = useId()
    const buttonRef = useRef<HTMLButtonElement>(null)
    const bubbleRef = useRef<HTMLDivElement>(null)
    const [isHovered, setIsHovered] = useState(false)
    const [isPinned, setIsPinned] = useState(false)
    const isOpen = isHovered || isPinned

    const button = buttonRef.current?.getBoundingClientRect()
    const gap = 6

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                className="conduction__info"
                aria-label={label}
                aria-expanded={isOpen}
                aria-describedby={isOpen ? bubbleId : undefined}
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
                onFocus={() => setIsHovered(true)}
                onBlur={(blur) => {
                    setIsHovered(false)

                    if (!bubbleRef.current?.contains(blur.relatedTarget)) {
                        setIsPinned(false)
                    }
                }}
                onClick={() => setIsPinned((wasPinned) => !wasPinned)}
            >
                <svg
                    viewBox="0 0 16 16"
                    width="12"
                    height="12"
                    aria-hidden="true"
                >
                    <circle
                        cx="8"
                        cy="8"
                        r="7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                    />
                    <circle cx="8" cy="4.8" r="0.9" fill="currentColor" />
                    <path
                        d="M8 7.2v4.6"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                    />
                </svg>
            </button>
            {isOpen && (
                <div
                    ref={bubbleRef}
                    id={bubbleId}
                    role="tooltip"
                    onBlur={(blur) => {
                        const isStillInside = [bubbleRef, buttonRef].some(
                            (ref) => ref.current?.contains(blur.relatedTarget)
                        )

                        if (!isStillInside) {
                            setIsPinned(false)
                        }
                    }}
                    className="signal-flow__tooltip conduction__bubble"
                    style={
                        button
                            ? {
                                  left: button.right,
                                  top: button.bottom + gap,
                              }
                            : undefined
                    }
                >
                    <div className="signal-flow__tooltip-title">
                        {details.title}
                    </div>
                    <dl className="signal-flow__tooltip-details">
                        {details.rows.map(([name, value]) => (
                            <InfoRow key={name} name={name}>
                                {value}
                            </InfoRow>
                        ))}
                        <InfoEvidence evidence={details.evidence} />
                    </dl>
                </div>
            )}
        </>
    )
}

interface InfoBubbleProps {
    label: string
    details: InfoDetails
}

interface Route {
    terminal: string
    connections: Connection[]
    loopsBack: boolean
}

function startingRoutesOf(flow: Flow) {
    return startsOf(flow)
        .map((input) => ({
            input,
            routes: withoutRepeatedRoutes(
                partsStartingAt(input, flow).flatMap((part) =>
                    routesFrom(part, input, [], streamOf(part, input))
                )
            ),
        }))
        .filter(({ routes }) => routes.length > 0)
}

function withoutRepeatedRoutes(routes: Route[]) {
    const keyOf = ({ connections }: Route) =>
        connections.map(({ id }) => id).join(' ')

    return [
        ...new Map(
            routes.map((route) => [keyOf(route), route] as const)
        ).values(),
    ]
}

function startGroupsOf(
    startingRoutes: { input: string; routes: Route[] }[],
    nodes: FlowNode[]
) {
    const groups: StartGroup[] = []

    for (const { input, routes } of startingRoutes) {
        const node = nodes.find(({ id }) => id === input)
        const stream = node?.site ? node.siteLabel : undefined
        const start = { input, routes }
        const group = stream
            ? groups.find((each) => each.stream === stream)
            : undefined

        if (group) {
            group.starts.push(start)
        } else {
            groups.push({
                key: stream ? `stream:${stream}` : input,
                stream,
                starts: [start],
            })
        }
    }

    return groups
}

interface StartGroup {
    key: string
    stream?: string
    starts: { input: string; routes: Route[] }[]
}

function hasSideLengths({ lengthCm }: Connection) {
    return typeof lengthCm === 'object'
}

function streamOf(flow: Flow, input: string) {
    const start = flow.nodes.find(({ id }) => id === input)
    return start?.site ? start.siteLabel : undefined
}

function routesFrom(
    flow: Flow,
    structure: string,
    path: Connection[],
    stream?: string
): Route[] {
    const outgoing = flow.edges.filter(
        (connection) =>
            connection.source === structure &&
            connection.target !== structure &&
            carriesStream(connection, stream)
    )
    const passed = new Set([...path.map(({ source }) => source), structure])

    if (outgoing.length === 0) {
        return path.length > 0
            ? [{ terminal: structure, connections: path, loopsBack: false }]
            : []
    }

    return outgoing.flatMap((connection) => {
        const nextPath = [...path, connection]

        return passed.has(connection.target)
            ? [
                  {
                      terminal: connection.target,
                      connections: nextPath,
                      loopsBack: true,
                  },
              ]
            : routesFrom(flow, connection.target, nextPath, stream)
    })
}

function routeHeadingOf(
    route: Route,
    labelOf: (id: string) => string,
    abbreviationOf: (id: string) => string
) {
    const passedThrough = route.connections
        .slice(0, -1)
        .map(({ target }) => abbreviationOf(target))

    return passedThrough.length > 0
        ? `to ${labelOf(route.terminal)} via ${passedThrough.join(' → ')}`
        : `to ${labelOf(route.terminal)}`
}

function sideOf(side: Side) {
    return `${side} side`
}

function routePartsOf(route: Route, heightCm: number) {
    const branchAt = route.connections.findIndex(hasSideLengths)

    if (branchAt === -1) {
        return { shared: rowsAlong(route.connections, heightCm).rows }
    }

    const shared = rowsAlong(route.connections.slice(0, branchAt), heightCm)

    return {
        shared: shared.rows,
        branches: sides.map((side) => ({
            side,
            rows: rowsAlong(
                route.connections.slice(branchAt),
                heightCm,
                side,
                shared.arrivedMs
            ).rows,
        })),
    }
}

function rowsAlong(
    connections: Connection[],
    heightCm: number,
    side?: Side,
    startedMs: number | undefined = 0
) {
    let arrivedMs: number | undefined = startedMs

    const rows = connections.flatMap((connection) => {
        const lengthCm = personLengthCmOf(connection, heightCm, side)
        const fibers: (Fiber | undefined)[] = connection.fibers?.length
            ? connection.fibers
            : [undefined]
        const connectionStartedMs = arrivedMs

        const connectionRows: RouteRow[] = fibers.map((fiber, fiberIndex) => {
            const timeMs =
                fiber && lengthCm !== undefined
                    ? msToTravel(lengthCm, averageMpsOf(fiber))
                    : undefined

            return {
                connection,
                side,
                fiber,
                fiberIndex,
                fiberCount: fibers.length,
                lengthCm,
                timeMs,
                arrivalMs:
                    connectionStartedMs !== undefined && timeMs !== undefined
                        ? connectionStartedMs + timeMs
                        : undefined,
            }
        })

        arrivedMs =
            connectionRows.length === 1
                ? connectionRows[0].arrivalMs
                : undefined

        return connectionRows
    })

    return { rows, arrivedMs }
}

interface RouteRow {
    connection: Connection
    side?: Side
    fiber?: Fiber
    fiberIndex: number
    fiberCount: number
    lengthCm?: number
    timeMs?: number
    arrivalMs?: number
}

function routeTotalsOf(
    route: Route,
    heightCm: number
): RouteTotal[] | undefined {
    const { shared, branches } = routePartsOf(route, heightCm)
    const parts = branches
        ? branches.map(({ side, rows }) => ({
              side,
              rows: [...shared, ...rows],
          }))
        : [{ side: undefined, rows: shared }]

    if (!parts.every(({ rows }) => canTotal(route, rows))) {
        return undefined
    }

    return parts.map(({ side, rows }) => ({
        side,
        lengthCm: sumOf(rows.map(({ lengthCm }) => lengthCm)),
        timeMs: sumOf(rows.map(({ timeMs }) => timeMs)),
    }))
}

interface RouteTotal {
    side?: Side
    lengthCm: number
    timeMs: number
}

function canTotal(route: Route, rows: RouteRow[]) {
    return (
        !route.loopsBack &&
        rows.length === route.connections.length &&
        rows.every(
            ({ lengthCm, timeMs }) =>
                lengthCm !== undefined && timeMs !== undefined
        )
    )
}

function personLengthCmOf(
    connection: Connection,
    heightCm: number,
    side?: Side
) {
    const { scalesWithHeight } = connection
    const lengthCm = referenceLengthCmOf(connection, side)

    if (lengthCm === undefined) {
        return undefined
    }

    return scalesWithHeight
        ? (lengthCm * heightCm) / referenceHeightCm
        : lengthCm
}

function referenceLengthCmOf({ lengthCm }: Connection, side?: Side) {
    if (typeof lengthCm === 'object') {
        return side ? lengthCm[side] : undefined
    }

    return lengthCm
}

function timeText(ms?: number) {
    return ms === undefined ? notShown : `${Math.round(ms)} ms`
}

function sumOf(values: (number | undefined)[]) {
    return values.reduce<number>((total, value) => total + (value ?? 0), 0)
}

export interface Flow {
    nodes: FlowNode[]
    edges: Connection[]
    parts?: Flow[]
}

export interface FlowNode extends SimpleNode {
    level?: string
    site?: string
    siteLabel?: string
}

export interface Connection extends LateralizedEdge {
    lengthCm?: number | Record<Side, number>
    lengthEvidence?: Evidence[]
    scalesWithHeight?: boolean
    fibers?: Fiber[]
}

export interface Fiber {
    name: string
    isMyelinated: boolean
    minMps: number
    maxMps: number
    speedEvidence?: Evidence[]
}

export interface Evidence {
    citation: string
    doi?: string
    url?: string
    species?: string
    method?: string
    basis: 'measured' | 'derived' | 'estimated'
    note?: string
    verified?: 'full text' | 'abstract' | 'secondary'
}

export const referenceHeightCm = 175

export type Units = 'metric' | 'imperial'

const allUnits: Units[] = ['metric', 'imperial']

const unitNames: Record<Units, string> = {
    metric: 'Metric',
    imperial: 'Imperial',
}

export const cmPerInch = 2.54

const inchesPerFoot = 12

function feetAndInchesOf(cm: number) {
    const totalInches = Math.round(cm / cmPerInch)

    return {
        feet: Math.floor(totalInches / inchesPerFoot),
        inches: totalInches % inchesPerFoot,
    }
}

function cmFromFeetAndInches(feet: number, inches: number) {
    return (feet * inchesPerFoot + inches) * cmPerInch
}

const feetPerMeter = 3.28084

export function hasLengths(flow: Flow) {
    return flow.edges.some(({ lengthCm }) => lengthCm !== undefined)
}

type MergeableEdge = Edge & { mergedEdgeIds?: string[] }

interface HoveredConnection {
    connectionIds: string[]
    targetSide: Side
    x: number
    y: number
    opensLeftward: boolean
}

const ConnectionTooltip: React.FC<ConnectionTooltipProps> = ({
    hovered,
    children,
}) => {
    const { x, y, opensLeftward } = hovered
    const cursorGap = 14

    const tooltipRef = useRef<HTMLDivElement>(null)
    const [shiftPx, setShiftPx] = useState({ x: 0, y: 0 })

    useLayoutEffect(() => {
        const tooltip = tooltipRef.current!
        const card = tooltip.parentElement!

        const width = tooltip.offsetWidth
        const left = opensLeftward ? x - cursorGap - width : x + cursorGap

        setShiftPx({
            x: shiftIntoCard({ left, width, cardWidth: card.clientWidth }),
            y: shiftUpward({
                y,
                cursorGap,
                height: tooltip.offsetHeight,
                cardHeight: card.clientHeight,
            }),
        })
    }, [x, y, opensLeftward, children])

    return (
        <div
            ref={tooltipRef}
            role="tooltip"
            className={
                opensLeftward
                    ? 'signal-flow__tooltip signal-flow__tooltip--leftward'
                    : 'signal-flow__tooltip'
            }
            style={{
                left: opensLeftward ? x - cursorGap : x + cursorGap,
                marginLeft: shiftPx.x,
                marginTop: shiftPx.y,
                top: y + cursorGap,
            }}
        >
            {children}
        </div>
    )
}

const ConnectionDetails: React.FC<ConnectionDetailsProps> = ({ details }) => (
    <dl className="signal-flow__tooltip-details">
        {details.map(([label, value], index) => (
            <div
                key={index}
                className={
                    label === 'Fiber'
                        ? 'signal-flow__tooltip-row signal-flow__tooltip-row--fiber'
                        : 'signal-flow__tooltip-row'
                }
            >
                <dt>{label}</dt>
                <dd>
                    {label === 'Target' && '→ '}
                    {structureLabels.includes(label) ? (
                        <strong>{value}</strong>
                    ) : (
                        value
                    )}
                </dd>
            </div>
        ))}
    </dl>
)

interface ConnectionDetailsProps {
    details: [string, string][]
}

const MergedConnections: React.FC<MergedConnectionsProps> = ({
    connections,
    nodes,
}) => {
    const abbreviationOf = (id: string) =>
        nodes.find((node) => node.id === id)?.abbreviation ?? id
    const listed = connections.slice(0, maxListedConnections)
    const unlistedCount = connections.length - listed.length

    return (
        <>
            <div className="signal-flow__tooltip-title">
                {connections.length} connections
            </div>
            <ul className="signal-flow__tooltip-list">
                {listed.map(({ id, source, target, side }) => (
                    <li key={id}>
                        {abbreviationOf(source)} → {abbreviationOf(target)}
                        {side === 'ipsilateral' ? '' : ` ${sideTexts[side]}`}
                    </li>
                ))}
                {unlistedCount > 0 && <li>and {unlistedCount} more</li>}
            </ul>
        </>
    )
}

interface MergedConnectionsProps {
    connections: Connection[]
    nodes: SimpleNode[]
}

const maxListedConnections = 12

function shiftIntoCard(tooltip: {
    left: number
    width: number
    cardWidth: number
}) {
    const { left, width, cardWidth } = tooltip
    const lastLeft = cardWidth - width - cardEdgeGap

    return Math.max(cardEdgeGap, Math.min(left, lastLeft)) - left
}

function shiftUpward(tooltip: {
    y: number
    cursorGap: number
    height: number
    cardHeight: number
}) {
    const { y, cursorGap, height, cardHeight } = tooltip
    const topBelow = y + cursorGap

    if (topBelow + height <= cardHeight - cardEdgeGap) {
        return 0
    }

    const topAbove = y - cursorGap - height

    return Math.max(cardEdgeGap, topAbove) - topBelow
}

const cardEdgeGap = 8

const structureLabels = ['Source', 'Target']

interface ConnectionTooltipProps {
    hovered: HoveredConnection
    children: React.ReactNode
}

function connectionIdOf(drawnId: string) {
    return drawnId.split('-').slice(0, -2).join('-')
}

function targetSideOf(drawnId: string): Side {
    return drawnId.endsWith('-left') ? 'left' : 'right'
}

function detailsOf(
    { connection, targetSide }: { connection: Connection; targetSide: Side },
    nodes: SimpleNode[],
    heightCm: number,
    units: Units
) {
    const { source, target, side, scalesWithHeight, fibers = [] } = connection
    const labelOf = (id: string) =>
        nodes.find((node) => node.id === id)?.label ?? id

    const rows: [string, string][] = [
        ['Source', labelOf(source)],
        ['Target', labelOf(target)],
        ['Side', sideTexts[side]],
    ]
    const personLengthCm = personLengthCmOf(connection, heightCm, targetSide)

    if (personLengthCm === undefined) {
        return rows
    }

    const length = hasSideLengths(connection)
        ? `≈ ${lengthText(personLengthCm, units)} on the ${sideOf(targetSide)}`
        : `≈ ${lengthText(personLengthCm, units)}`

    rows.push([
        'Length',
        scalesWithHeight
            ? `${length}, scaled to ${heightText(heightCm, units)} tall`
            : `${length}, same at any height`,
    ])

    for (const fiber of fibers) {
        rows.push(
            ['Fiber', `${fiber.name}, ${myelinationOf(fiber).toLowerCase()}`],
            ['Speed', speedDetailOf(fiber, units)],
            ['Time', timeText(msToTravel(personLengthCm, averageMpsOf(fiber)))]
        )
    }

    return rows
}

function speedDetailOf(fiber: Fiber, units: Units) {
    const { minMps, maxMps } = fiber
    const average = speedText(averageMpsOf(fiber), units)

    if (minMps === maxMps) {
        return average
    }

    return `${average} (average of ${speedValueOf(minMps, units)}–${speedValueOf(maxMps, units)} ${speedUnits[units]})`
}

function lengthText(cm: number, units: Units) {
    return units === 'imperial'
        ? `${Math.round(cm / cmPerInch)} in`
        : `${Math.round(cm)} cm`
}

function heightText(cm: number, units: Units) {
    if (units === 'metric') {
        return `${Math.round(cm)} cm`
    }

    const { feet, inches } = feetAndInchesOf(cm)

    return `${feet}'${inches}"`
}

function averageMpsOf({ minMps, maxMps }: Fiber) {
    return (minMps + maxMps) / 2
}

function myelinationOf({ isMyelinated }: Fiber) {
    return isMyelinated ? 'Myelinated' : 'Unmyelinated'
}

function speedText(mps: number, units: Units) {
    return `${speedValueOf(mps, units)} ${speedUnits[units]}`
}

function speedValueOf(mps: number, units: Units) {
    if (units === 'metric') {
        return Number(mps.toFixed(2))
    }

    const fps = mps * feetPerMeter

    return fps < 10 ? Number(fps.toFixed(1)) : Math.round(fps)
}

const speedUnits: Record<Units, string> = { metric: 'm/s', imperial: 'ft/s' }

function msToTravel(lengthCm: number, speedMps: number) {
    const msPerSecond = 1000
    const cmPerMeter = 100

    return (lengthCm / cmPerMeter / speedMps) * msPerSecond
}

const sideTexts: Record<LateralizedEdge['side'], string> = {
    ipsilateral: 'same side',
    contralateral: 'crosses midline',
    bilateral: 'both sides',
}

type Side = 'left' | 'right'

const sides: Side[] = ['left', 'right']

const sideNames: Record<Side, string> = { left: 'Left', right: 'Right' }

const dimmedOpacity = 0.25

function drawnGraphOf(
    flow: Flow,
    inputSides: Record<Side, boolean>,
    hiddenStarts: Set<string>
) {
    const reached = reachedFromInputs(flow, inputSides, hiddenStarts)

    if (!reached) {
        return {
            nodes: flow.nodes,
            edges: flow.edges.map((edge) => drawnEdgeOf(edge, flow)),
        }
    }

    const { structures, connections } = reached

    return {
        nodes: flow.nodes
            .filter(({ id }) => isOnAnySide(id, structures))
            .map((node) => ({
                ...node,
                opacity: opacityOf(node.id, structures, dimmedOpacity),
            })),
        edges: flow.edges
            .filter(({ id }) => isOnAnySide(id, connections))
            .map((edge) => ({
                ...drawnEdgeOf(edge, flow),
                opacity: opacityOf(edge.id, connections, 0),
            })),
    }
}

function isOnAnySide(id: string, reached: Set<string>) {
    return sides.some((side) => reached.has(`${id}-${side}`))
}

function opacityOf(id: string, reached: Set<string>, unreachedOpacity: number) {
    const onSide = (side: Side) =>
        reached.has(`${id}-${side}`) ? 1 : unreachedOpacity

    return { left: onSide('left'), right: onSide('right') }
}

function drawnEdgeOf(connection: Connection, { parts }: Flow) {
    const { id, source, target, side } = connection
    const stream = parts
        ? parts.flatMap((part, index) =>
              streamsWithin(part, id).map((each) => `${index} ${each}`)
          )
        : connection.stream

    return {
        id,
        source,
        target,
        side,
        ...(stream === undefined ? {} : { stream }),
    }
}

function streamsWithin({ edges }: Flow, id: string) {
    const connection = edges.find((edge) => edge.id === id)

    if (!connection) {
        return []
    }

    const { stream } = connection
    const everyStream = new Set(edges.flatMap((edge) => edge.stream ?? ''))

    return stream === undefined ? [...everyStream] : [stream].flat()
}

function reachedFromInputs(
    flow: Flow,
    inputSides: Record<Side, boolean>,
    hiddenStarts: Set<string>
) {
    if (sides.every((side) => inputSides[side]) && hiddenStarts.size === 0) {
        return undefined
    }

    const structures = new Set<string>()
    const connections = new Set<string>()

    for (const part of partsOf(flow)) {
        for (const input of inputsOf(part)) {
            if (!hiddenStarts.has(input)) {
                const reached = reachedFromInput(part, input, inputSides)
                reached.structures.forEach((id) => structures.add(id))
                reached.connections.forEach((id) => connections.add(id))
            }
        }
    }

    return { structures, connections }
}

function reachedFromInput(
    flow: Flow,
    input: string,
    inputSides: Record<Side, boolean>
) {
    const stream = streamOf(flow, input)
    const carrying = sidedConnectionsOf(
        flow.edges.filter((connection) => carriesStream(connection, stream))
    )
    const structures = new Set(
        sides
            .filter((side) => inputSides[side])
            .map((side) => `${input}-${side}`)
    )
    const connections = new Set<string>()

    for (const structure of structures) {
        for (const { id, from, to } of carrying) {
            if (from === structure) {
                connections.add(id)
                structures.add(to)
            }
        }
    }

    return { structures, connections }
}

function carriesStream(connection: Connection, stream?: string) {
    return (
        connection.stream === undefined ||
        stream === undefined ||
        [connection.stream].flat().includes(stream)
    )
}

function groupsOfSeveral({ nodes }: Flow) {
    const groups = nodes.flatMap(({ group }) => group ?? [])

    return [...new Set(groups)].filter(
        (group) => groups.indexOf(group) !== groups.lastIndexOf(group)
    )
}

function startLinesOf(flow: Flow) {
    const lines: { site?: string; starts: FlowNode[] }[] = []

    for (const id of startsOf(flow)) {
        const start = flow.nodes.find((node) => node.id === id)!
        const line = start.site
            ? lines.find(({ site }) => site === start.site)
            : undefined

        if (line) {
            line.starts.push(start)
        } else {
            lines.push({ site: start.site, starts: [start] })
        }
    }

    return lines
}

function withoutReciprocals(flow: Flow): Flow {
    if (!flow.parts) {
        return oneWayFlowOf(flow, flow.edges)
    }

    const parts = flow.parts.map((part) => oneWayFlowOf(part, flow.edges))
    const edges = parts.flatMap((part) => part.edges)
    const nodeIds = parts.flatMap(({ nodes }) => nodes.map(({ id }) => id))

    return {
        nodes: flow.nodes.filter(({ id }) => nodeIds.includes(id)),
        edges: flow.edges.flatMap(
            ({ id }) => edges.find((edge) => edge.id === id) ?? []
        ),
        parts,
    }
}

function oneWayFlowOf(flow: Flow, connections: Connection[]): Flow {
    const oneWay = {
        ...flow,
        edges: flow.edges.flatMap((connection) => {
            const side = oneWaySideOf(connection, connections)
            return side ? [{ ...connection, side }] : []
        }),
    }

    const starts = inputsOf(flow)
    const reachedBefore = structuresReachedFrom(starts, flow)
    const reachedNow = structuresReachedFrom(starts, oneWay)
    const isKept = (id: string) =>
        !isOnAnySide(id, reachedBefore) || isOnAnySide(id, reachedNow)

    return {
        nodes: flow.nodes.filter(({ id }) => isKept(id)),
        edges: oneWay.edges.filter(
            ({ source, target }) => isKept(source) && isKept(target)
        ),
    }
}

function oneWaySideOf(
    { source, target, side }: Connection,
    connections: Connection[]
) {
    const returningSides = connections
        .filter((other) => other.source === target && other.target === source)
        .flatMap((other) => branchesOf(other.side))
    const oneWayBranches = branchesOf(side).filter(
        (branch) => !returningSides.includes(branch)
    )

    return oneWayBranches.length > 1 ? 'bilateral' : oneWayBranches[0]
}

function branchesOf(side: Connection['side']): Connection['side'][] {
    return side === 'bilateral' ? ['ipsilateral', 'contralateral'] : [side]
}

function structuresReachedFrom(starts: string[], flow: Flow) {
    const bothSides = { left: true, right: true }

    return new Set(
        starts.flatMap((start) => [
            ...reachedFromInput(flow, start, bothSides).structures,
        ])
    )
}

function partsOf(flow: Flow) {
    return flow.parts ?? [flow]
}

function startsOf(flow: Flow) {
    const starts = new Set(partsOf(flow).flatMap(inputsOf))

    return flow.nodes.map(({ id }) => id).filter((id) => starts.has(id))
}

function partsStartingAt(input: string, flow: Flow) {
    return partsOf(flow).filter((part) => inputsOf(part).includes(input))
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
                id: `${edge.id}-${sourceSide}`,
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
