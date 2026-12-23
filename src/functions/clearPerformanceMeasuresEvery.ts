export default function clearPerformanceMeasuresEvery(
    intervalMs: number,
    timeline: Pick<Performance, 'clearMeasures'> = performance
) {
    const id = setInterval(() => timeline.clearMeasures(), intervalMs)

    return () => clearInterval(id)
}
