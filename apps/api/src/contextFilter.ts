import type {
  CompanionPermissions,
  CompanionPersonalContext,
  UsedContextSummary,
} from './types.js'

/**
 * Defense-in-depth server-side consent filter.
 * Independently strips any personal data category whose permission flag is false,
 * even if a client accidentally sent it over the wire.
 */
export function filterContextByPermissions(
  rawContext: CompanionPersonalContext,
  permissions: CompanionPermissions,
): {
  filteredContext: CompanionPersonalContext
  usedContextSummary: UsedContextSummary
} {
  const filteredContext: CompanionPersonalContext = {}

  const includedPeriodHistory =
    permissions.allowPeriodHistory && rawContext.periodHistory !== undefined
  const includedDailyLogs =
    permissions.allowDailyLogs &&
    rawContext.dailyLogs !== undefined &&
    rawContext.dailyLogs.length > 0
  const includedProfile =
    permissions.allowProfile && rawContext.profile !== undefined

  if (includedPeriodHistory && rawContext.periodHistory) {
    filteredContext.periodHistory = {
      totalLoggedPeriods: rawContext.periodHistory.totalLoggedPeriods,
      completedCyclesCount: rawContext.periodHistory.completedCyclesCount,
      averageCycleLengthDays: rawContext.periodHistory.averageCycleLengthDays,
      currentCycleDay: rawContext.periodHistory.currentCycleDay,
      estimatedWindowStart: rawContext.periodHistory.estimatedWindowStart,
      estimatedWindowEnd: rawContext.periodHistory.estimatedWindowEnd,
      confidence: rawContext.periodHistory.confidence,
      recentPeriods: rawContext.periodHistory.recentPeriods.slice(0, 12),
    }
  }

  if (includedDailyLogs && rawContext.dailyLogs) {
    filteredContext.dailyLogs = rawContext.dailyLogs.slice(0, 14)
  }

  if (includedProfile && rawContext.profile) {
    filteredContext.profile = {
      displayName: rawContext.profile.displayName,
      usualCycleLengthDays: rawContext.profile.usualCycleLengthDays,
      usualPeriodDurationDays: rawContext.profile.usualPeriodDurationDays,
      regularity: rawContext.profile.regularity,
      heightSummary: rawContext.profile.heightSummary,
      weightSummary: rawContext.profile.weightSummary,
    }
  }

  return {
    filteredContext,
    usedContextSummary: {
      includedPeriodHistory,
      includedDailyLogs,
      includedProfile,
    },
  }
}
