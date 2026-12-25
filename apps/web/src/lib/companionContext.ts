import { compareDateStrings } from '@period-tracker/shared'
import type {
  CompanionPermissions,
  CompanionPersonalContext,
} from '../types/companion'
import type {
  CyclePreferences,
  CycleSummary,
  DailyLogEntry,
  DateString,
  PeriodLogEntry,
} from '../types/tracker'

const MAX_RECENT_PERIODS = 12
const MAX_RECENT_DAILY_LOGS = 14

type BuildContextInput = {
  permissions: CompanionPermissions
  periodRecords: readonly PeriodLogEntry[]
  cycleSummary: CycleSummary
  logsByDate: Record<DateString, DailyLogEntry>
  cyclePreferences: CyclePreferences
}

function formatHeightSummary(prefs: CyclePreferences): string | null {
  if (!prefs.height) return null
  return prefs.height.unit === 'cm'
    ? `${prefs.height.cm} cm`
    : `${prefs.height.feet} ft ${prefs.height.inches} in`
}

function formatWeightSummary(prefs: CyclePreferences): string | null {
  if (!prefs.weight) return null
  return `${prefs.weight.value} ${prefs.weight.unit}`
}

/**
 * Builds the personal context object strictly according to the user's granted
 * permissions. Disallowed categories are omitted entirely so they are never
 * transmitted over the network.
 */
export function buildCompanionContext({
  permissions,
  periodRecords,
  cycleSummary,
  logsByDate,
  cyclePreferences,
}: BuildContextInput): CompanionPersonalContext {
  const context: CompanionPersonalContext = {}

  if (permissions.allowPeriodHistory) {
    const recentPeriods = [...periodRecords]
      .sort((a, b) => compareDateStrings(b.startDate, a.startDate))
      .slice(0, MAX_RECENT_PERIODS)
      .map((record) => ({
        startDate: record.startDate,
        ...(record.endDate ? { endDate: record.endDate } : {}),
      }))

    context.periodHistory = {
      totalLoggedPeriods: periodRecords.length,
      completedCyclesCount: cycleSummary.cycles.length,
      averageCycleLengthDays: cycleSummary.averageCycleLength,
      currentCycleDay: cycleSummary.currentCycleDay,
      estimatedWindowStart: cycleSummary.nextPeriodEstimate.windowStartDate,
      estimatedWindowEnd: cycleSummary.nextPeriodEstimate.windowEndDate,
      confidence: cycleSummary.nextPeriodEstimate.confidence,
      recentPeriods,
    }
  }

  if (permissions.allowDailyLogs) {
    // Only include explicitly logged days — never fabricate unlogged days as "none".
    const recentLogs = Object.entries(logsByDate)
      .filter(
        ([, entry]) =>
          entry.flow !== null ||
          entry.mood !== null ||
          entry.symptoms.length > 0,
      )
      .sort(([a], [b]) => compareDateStrings(b, a))
      .slice(0, MAX_RECENT_DAILY_LOGS)
      .map(([date, entry]) => ({
        date,
        flow: entry.flow,
        mood: entry.mood,
        symptoms: [...entry.symptoms],
      }))

    if (recentLogs.length > 0) {
      context.dailyLogs = recentLogs
    }
  }

  if (permissions.allowProfile) {
    context.profile = {
      displayName: cyclePreferences.displayName,
      usualCycleLengthDays: cyclePreferences.usualCycleLengthDays,
      usualPeriodDurationDays: cyclePreferences.usualPeriodDurationDays,
      regularity: cyclePreferences.regularity,
      heightSummary: formatHeightSummary(cyclePreferences),
      weightSummary: formatWeightSummary(cyclePreferences),
    }
  }

  return context
}

/**
 * Generates an honest human-readable summary of exactly what will be shared
 * with the AI provider on the next message.
 */
export function describeIncludedContext(
  permissions: CompanionPermissions,
  periodCount: number,
  dailyLogCount: number,
): string[] {
  const summary: string[] = []

  if (permissions.allowPeriodHistory) {
    summary.push(
      `Period history (${Math.min(periodCount, MAX_RECENT_PERIODS)} of ${periodCount} recent)`,
    )
  }
  if (permissions.allowDailyLogs) {
    if (dailyLogCount > 0) {
      summary.push(
        `Daily check-ins (${Math.min(dailyLogCount, MAX_RECENT_DAILY_LOGS)} of ${dailyLogCount} logged days)`,
      )
    } else {
      summary.push('Daily check-ins (none logged yet)')
    }
  }
  if (permissions.allowProfile) {
    summary.push('Profile & cycle preferences')
  }

  return summary
}
