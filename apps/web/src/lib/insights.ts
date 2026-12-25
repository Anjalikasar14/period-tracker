import {
  MAX_RECENT_CYCLES_FOR_AVERAGE,
  calculatePeriodDuration,
  compareDateStrings,
} from '@period-tracker/shared'
import { FLOW_OPTIONS, MOOD_OPTIONS, SYMPTOM_OPTIONS } from '../data/mockData'
import type {
  CycleSummary,
  DailyLogEntry,
  DateString,
  FlowLevel,
  MoodOption,
  PeriodLogEntry,
} from '../types/tracker'

export type DateRange = {
  startDate: DateString
  endDate: DateString
}

export type CycleTrendPoint = {
  startDate: DateString
  nextStartDate: DateString
  lengthDays: number
}

export type PeriodDurationPoint = {
  startDate: DateString
  endDate: DateString
  durationDays: number
}

export type FlowDistributionItem = {
  flow: FlowLevel
  label: string
  count: number
  percent: number
}

export type MoodDistributionItem = {
  mood: MoodOption
  label: string
  count: number
  percent: number
}

export type SymptomCountItem = {
  id: string
  label: string
  daysCount: number
}

export type InsightsSnapshot = {
  totalPeriods: number
  ongoingPeriodCount: number
  legacyOverallFlowCount: number
  completedCyclesCount: number
  averageWindowCount: number
  averageCycleLength: number | null
  shortestCycleLength: number | null
  longestCycleLength: number | null
  allCyclesRange: DateRange | null
  averageCycleRange: DateRange | null
  variabilityDays: number | null
  consistencyLabel: string
  hasEnoughCyclesForConsistency: boolean
  hasOverlappingPeriods: boolean
  periodDurations: PeriodDurationPoint[]
  averagePeriodDuration: number | null
  durationRange: DateRange | null
  recentCycleTrend: CycleTrendPoint[]
  recentDurationTrend: PeriodDurationPoint[]
  flowDistribution: FlowDistributionItem[]
  flowLoggedDays: number
  flowDateRange: DateRange | null
  moodDistribution: MoodDistributionItem[]
  moodLoggedDays: number
  moodDateRange: DateRange | null
  symptomCounts: SymptomCountItem[]
  symptomLoggedDays: number
  symptomDateRange: DateRange | null
  totalCheckInDays: number
}

const FLOW_ORDER: FlowLevel[] = ['heavy', 'medium', 'light', 'spotting', 'none']
const FLOW_LABEL_MAP = new Map(FLOW_OPTIONS.map((o) => [o.value, o.label]))
const MOOD_LABEL_MAP = new Map(MOOD_OPTIONS.map((o) => [o.value, o.label]))
const SYMPTOM_LABEL_MAP = new Map(SYMPTOM_OPTIONS.map((o) => [o.id, o.label]))

function getDateRange(dates: readonly DateString[]): DateRange | null {
  if (dates.length === 0) return null

  const sorted = [...dates].sort(compareDateStrings)
  const startDate = sorted[0]
  const endDate = sorted[sorted.length - 1]
  if (!startDate || !endDate) return null

  return { startDate, endDate }
}

/**
 * Pure frontend aggregation consuming `cycleSummary` (from @period-tracker/shared)
 * and `logsByDate` without duplicating cycle-interval calculations.
 *
 * Strictly excludes:
 * - Missing/unlogged dates from daily flow totals (never counted as "No bleeding").
 * - Legacy read-only `legacyOverallFlow` values from daily flow distributions.
 * - Ongoing periods (no `endDate`) from period duration averages and charts.
 */
export function buildInsightsSnapshot(
  periodRecords: readonly PeriodLogEntry[],
  cycleSummary: CycleSummary,
  logsByDate: Record<DateString, DailyLogEntry>,
): InsightsSnapshot {
  const { validPeriods, cycles, averageCycleLength, nextPeriodEstimate } =
    cycleSummary

  const totalPeriods = validPeriods.length
  const ongoingPeriodCount = validPeriods.filter((p) => !p.endDate).length
  const legacyOverallFlowCount = periodRecords.filter(
    (p) => p.legacyOverallFlow !== undefined,
  ).length

  const completedCyclesCount = cycles.length
  const recentCycleTrend = cycles.slice(-MAX_RECENT_CYCLES_FOR_AVERAGE)
  const averageWindowCount = recentCycleTrend.length

  const allLengths = cycles.map((cycle) => cycle.lengthDays)
  const shortestCycleLength =
    allLengths.length > 0 ? Math.min(...allLengths) : null
  const longestCycleLength =
    allLengths.length > 0 ? Math.max(...allLengths) : null

  const firstCycle = cycles[0]
  const lastCycle = cycles[cycles.length - 1]
  const allCyclesRange: DateRange | null =
    firstCycle && lastCycle
      ? {
          startDate: firstCycle.startDate,
          endDate: lastCycle.nextStartDate,
        }
      : null

  const firstAvgCycle = recentCycleTrend[0]
  const lastAvgCycle = recentCycleTrend[recentCycleTrend.length - 1]
  const averageCycleRange: DateRange | null =
    firstAvgCycle && lastAvgCycle
      ? {
          startDate: firstAvgCycle.startDate,
          endDate: lastAvgCycle.nextStartDate,
        }
      : null

  // Do NOT label consistency with fewer than 3 completed cycles.
  const hasEnoughCyclesForConsistency = completedCyclesCount >= 3
  const variabilityDays = hasEnoughCyclesForConsistency
    ? nextPeriodEstimate.variabilityDays
    : null

  let consistencyLabel = 'Insufficient data'
  if (hasEnoughCyclesForConsistency && variabilityDays !== null) {
    if (variabilityDays <= 2) {
      consistencyLabel = 'Low variation (≤2d)'
    } else if (variabilityDays <= 5) {
      consistencyLabel = 'Moderate variation (3–5d)'
    } else {
      consistencyLabel = 'Higher variation (>5d)'
    }
  }

  // Period durations: only valid periods that have an actual recorded endDate.
  const periodDurations: PeriodDurationPoint[] = []
  for (const period of validPeriods) {
    const durationDays = calculatePeriodDuration(period)
    if (durationDays !== null && period.endDate) {
      periodDurations.push({
        startDate: period.startDate,
        endDate: period.endDate,
        durationDays,
      })
    }
  }

  const averagePeriodDuration =
    periodDurations.length > 0
      ? Math.round(
          periodDurations.reduce((sum, item) => sum + item.durationDays, 0) /
            periodDurations.length,
        )
      : null

  const firstDuration = periodDurations[0]
  const lastDuration = periodDurations[periodDurations.length - 1]
  const durationRange: DateRange | null =
    firstDuration && lastDuration
      ? {
          startDate: firstDuration.startDate,
          endDate: lastDuration.endDate,
        }
      : null

  const recentDurationTrend = periodDurations.slice(
    -MAX_RECENT_CYCLES_FOR_AVERAGE,
  )

  // Daily flow, mood, and symptom aggregations — strictly actual logged entries only.
  const logEntries = Object.entries(logsByDate).sort(([a], [b]) =>
    compareDateStrings(a, b),
  )
  const totalCheckInDays = logEntries.length

  const flowCounts = new Map<FlowLevel, number>()
  const flowDates: DateString[] = []

  const moodCounts = new Map<MoodOption, number>()
  const moodDates: DateString[] = []

  const symptomDayCounts = new Map<string, number>()
  const symptomDates: DateString[] = []

  for (const [dateKey, entry] of logEntries) {
    if (entry.flow !== null) {
      flowCounts.set(entry.flow, (flowCounts.get(entry.flow) ?? 0) + 1)
      flowDates.push(dateKey)
    }

    if (entry.mood !== null) {
      moodCounts.set(entry.mood, (moodCounts.get(entry.mood) ?? 0) + 1)
      moodDates.push(dateKey)
    }

    if (entry.symptoms.length > 0) {
      symptomDates.push(dateKey)
      for (const symptomId of entry.symptoms) {
        symptomDayCounts.set(
          symptomId,
          (symptomDayCounts.get(symptomId) ?? 0) + 1,
        )
      }
    }
  }

  const flowLoggedDays = flowDates.length
  const flowDistribution: FlowDistributionItem[] = FLOW_ORDER.filter(
    (flow) => (flowCounts.get(flow) ?? 0) > 0,
  ).map((flow) => {
    const count = flowCounts.get(flow) ?? 0
    return {
      flow,
      label: FLOW_LABEL_MAP.get(flow) ?? flow,
      count,
      percent:
        flowLoggedDays > 0 ? Math.round((count / flowLoggedDays) * 100) : 0,
    }
  })

  const moodLoggedDays = moodDates.length
  const moodDistribution: MoodDistributionItem[] = Array.from(
    moodCounts.entries(),
  )
    .sort((a, b) => b[1] - a[1])
    .map(([mood, count]) => ({
      mood,
      label: MOOD_LABEL_MAP.get(mood) ?? mood,
      count,
      percent:
        moodLoggedDays > 0 ? Math.round((count / moodLoggedDays) * 100) : 0,
    }))

  const symptomLoggedDays = symptomDates.length
  const symptomCounts: SymptomCountItem[] = Array.from(
    symptomDayCounts.entries(),
  )
    .sort((a, b) => b[1] - a[1])
    .map(([id, daysCount]) => ({
      id,
      label: SYMPTOM_LABEL_MAP.get(id) ?? id,
      daysCount,
    }))

  return {
    totalPeriods,
    ongoingPeriodCount,
    legacyOverallFlowCount,
    completedCyclesCount,
    averageWindowCount,
    averageCycleLength,
    shortestCycleLength,
    longestCycleLength,
    allCyclesRange,
    averageCycleRange,
    variabilityDays,
    consistencyLabel,
    hasEnoughCyclesForConsistency,
    hasOverlappingPeriods: cycleSummary.issues.overlappingPeriods.length > 0,
    periodDurations,
    averagePeriodDuration,
    durationRange,
    recentCycleTrend,
    recentDurationTrend,
    flowDistribution,
    flowLoggedDays,
    flowDateRange: getDateRange(flowDates),
    moodDistribution,
    moodLoggedDays,
    moodDateRange: getDateRange(moodDates),
    symptomCounts,
    symptomLoggedDays,
    symptomDateRange: getDateRange(symptomDates),
    totalCheckInDays,
  }
}
