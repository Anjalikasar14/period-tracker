import {
  MAX_RECENT_CYCLES_FOR_AVERAGE,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { useMemo } from 'react'
import { buildInsightsSnapshot, type DateRange } from '../../lib/insights'
import type {
  CycleSummary,
  DailyLogEntry,
  DateString,
  FlowLevel,
  PeriodLogEntry,
} from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { FloralCluster, LeafSprig, RibbonTape, SparkleDoodle } from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { InfoIcon, PlusIcon } from '../ui/Icons'

type InsightsViewProps = {
  periodRecords: PeriodLogEntry[]
  cycleSummary: CycleSummary
  logsByDate: Record<DateString, DailyLogEntry>
  showOvulationEstimates: boolean
  onOpenLogPeriod: () => void
  onOpenCalendar: () => void
  onOpenProfile: () => void
}

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

const MONTH_DAY_YEAR_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatShortDate(date: DateString): string {
  return SHORT_DATE_FORMATTER.format(new Date(parseDateToUtcMs(date)))
}

function formatDateRange(range: DateRange | null): string | null {
  if (!range) return null
  if (range.startDate === range.endDate) {
    return MONTH_DAY_YEAR_FORMATTER.format(
      new Date(parseDateToUtcMs(range.startDate)),
    )
  }
  return `${formatShortDate(range.startDate)} – ${MONTH_DAY_YEAR_FORMATTER.format(
    new Date(parseDateToUtcMs(range.endDate)),
  )}`
}

function getFlowBarClass(flow: FlowLevel): string {
  switch (flow) {
    case 'heavy':
      return 'bg-burgundy-700'
    case 'medium':
      return 'bg-dusty-400'
    case 'light':
      return 'bg-dusty-200 ring-1 ring-inset ring-burgundy-700/75'
    case 'spotting':
      return 'bg-sage-300 ring-1 ring-inset ring-sage-700'
    case 'none':
      return 'bg-ink/55'
  }
}

export function InsightsView({
  periodRecords,
  cycleSummary,
  logsByDate,
  showOvulationEstimates,
  onOpenLogPeriod,
  onOpenCalendar,
  onOpenProfile,
}: InsightsViewProps) {
  const insights = useMemo(
    () => buildInsightsSnapshot(periodRecords, cycleSummary, logsByDate),
    [periodRecords, cycleSummary, logsByDate],
  )

  const hasAnyData =
    insights.totalPeriods > 0 || insights.totalCheckInDays > 0

  if (!hasAnyData) {
    return (
      <Card className="relative overflow-hidden bg-gradient-to-br from-surface via-dusty-50/65 to-sage-50/45 p-8 text-center sm:p-12">
        <RibbonTape
          tone="sage"
          className="pointer-events-none absolute -top-1 left-10 hidden h-3.5 w-20 -rotate-2 opacity-80 sm:block"
        />
        <SparkleDoodle className="pointer-events-none absolute top-5 right-6 hidden h-6 w-6 opacity-90 sm:block" />
        <div className="mx-auto flex h-24 w-28 items-center justify-center rounded-full border border-dashed border-sage-300 bg-surface/80">
          <FloralCluster className="h-18 w-22" />
        </div>
        <h2 className="mt-4 font-serif text-2xl font-medium tracking-tight text-burgundy-700">
          Abhi insights ban rahe hain ♡
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
          Jab tum periods aur daily check-ins log karogi, yaha tumhare actual
          data ke basis par clean patterns aur trends dikhenge. No fake numbers,
          no pressure.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenLogPeriod}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-burgundy-700 px-5 py-2.5 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Log Period</span>
          </button>
          <button
            type="button"
            onClick={onOpenCalendar}
            className="min-h-[44px] rounded-full border border-border-strong bg-surface px-5 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
          >
            Go to Dashboard
          </button>
        </div>
      </Card>
    )
  }

  const maxCycleBarDays = Math.max(
    ...insights.recentCycleTrend.map((item) => item.lengthDays),
    1,
  )
  const maxDurationBarDays = Math.max(
    ...insights.recentDurationTrend.map((item) => item.durationDays),
    1,
  )
  const maxSymptomDays = Math.max(
    ...insights.symptomCounts.map((item) => item.daysCount),
    1,
  )

  const avgCycleRangeLabel = formatDateRange(insights.averageCycleRange)
  const allCyclesRangeLabel = formatDateRange(insights.allCyclesRange)
  const durationRangeLabel = formatDateRange(insights.durationRange)
  const flowRangeLabel = formatDateRange(insights.flowDateRange)
  const moodRangeLabel = formatDateRange(insights.moodDateRange)
  const symptomRangeLabel = formatDateRange(insights.symptomDateRange)

  const { ovulationEstimate } = cycleSummary

  return (
    <div className="space-y-6">
      {/* Overlapping legacy warning (mirrors Cycle History) */}
      {insights.hasOverlappingPeriods && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-blush-300 bg-blush-50 px-4 py-3.5 text-xs leading-relaxed text-blush-700"
        >
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-blush-700" />
          <p>
            Kuch periods ki dates overlap kar rahi hain — unhe cycle-length
            insights se alag rakha gaya hai jab tak tum Cycle History mein review
            na karo.
          </p>
        </div>
      )}

      {/* Section 1: Cycle overview stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4 sm:p-5">
          <p className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
            {insights.averageWindowCount === 1
              ? 'Recorded cycle length'
              : 'Avg Cycle Length'}
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-burgundy-700">
            {insights.averageCycleLength !== null
              ? `${insights.averageCycleLength}d`
              : '—'}
          </p>
          <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
            {insights.completedCyclesCount > 0
              ? `Last ${insights.averageWindowCount} of up to ${MAX_RECENT_CYCLES_FOR_AVERAGE} completed ${
                  insights.averageWindowCount === 1 ? 'cycle' : 'cycles'
                }${avgCycleRangeLabel ? ` · ${avgCycleRangeLabel}` : ''}`
              : 'Log 2 distinct periods to calculate'}
          </p>
        </Card>

        <Card className="p-4 sm:p-5">
          <p className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
            Avg Period Duration
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-burgundy-700">
            {insights.averagePeriodDuration !== null
              ? `${insights.averagePeriodDuration}d`
              : '—'}
          </p>
          <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
            {insights.periodDurations.length > 0
              ? `Based on ${insights.periodDurations.length} ${
                  insights.periodDurations.length === 1 ? 'period' : 'periods'
                } with end dates${durationRangeLabel ? ` · ${durationRangeLabel}` : ''}`
              : 'Add an end date to calculate'}
          </p>
        </Card>

        <Card className="border-dusty-200/80 bg-dusty-50/70 p-4 sm:p-5">
          <p className="text-[11px] font-medium tracking-wider text-burgundy-700 uppercase">
            Periods Logged
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-burgundy-700">
            {insights.totalPeriods}
          </p>
          <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
            {insights.ongoingPeriodCount > 0
              ? `${insights.ongoingPeriodCount} without end date yet`
              : `${insights.completedCyclesCount} completed ${
                  insights.completedCyclesCount === 1 ? 'cycle' : 'cycles'
                }`}
          </p>
        </Card>

        <Card className="border-sage-200/80 bg-sage-50/65 p-4 sm:p-5">
          <p className="text-[11px] font-medium tracking-wider text-sage-800 uppercase">
            Cycle Variation
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-burgundy-700">
            {insights.hasEnoughCyclesForConsistency &&
            insights.variabilityDays !== null
              ? `±${insights.variabilityDays}d`
              : '—'}
          </p>
          <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
            {insights.hasEnoughCyclesForConsistency
              ? `${insights.consistencyLabel} · ${insights.averageWindowCount} cycles`
              : 'Insufficient data (needs 3+ completed cycles)'}
          </p>
        </Card>
      </div>

      {/* Section 2: Cycle & Duration Trend Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Historical Cycle Lengths */}
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-medium tracking-tight text-ink">
                Historical Cycle Lengths
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                {insights.completedCyclesCount > 0
                  ? `Showing last ${insights.recentCycleTrend.length} of ${insights.completedCyclesCount} completed ${
                      insights.completedCyclesCount === 1 ? 'cycle' : 'cycles'
                    }${avgCycleRangeLabel ? ` · ${avgCycleRangeLabel}` : ''}`
                  : 'Actual history only — never uses your setup preference or 28-day default'}
              </p>
            </div>
            {insights.completedCyclesCount > 0 &&
              insights.completedCyclesCount < 3 && (
                <Badge variant="neutral">Early snapshot</Badge>
              )}
          </div>

          {insights.recentCycleTrend.length > 0 ? (
            <figure className="mt-6">
              <div className="overflow-x-auto pb-1">
                <div className="min-w-[260px]">
                  <div className="flex h-48 items-end gap-2.5 border-b border-border-soft px-1 pb-2 sm:gap-3">
                    {insights.recentCycleTrend.map((point) => {
                      const heightPercent = Math.max(
                        Math.round((point.lengthDays / maxCycleBarDays) * 100),
                        14,
                      )
                      return (
                        <div
                          key={`${point.startDate}-${point.nextStartDate}`}
                          className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                        >
                          <span className="text-xs font-semibold tabular-nums text-ink">
                            {point.lengthDays}d
                          </span>
                          <div
                            className="w-full max-w-[44px] rounded-t-xl bg-gradient-to-t from-burgundy-700 to-dusty-200 transition-all"
                            style={{ height: `${heightPercent}%` }}
                            aria-hidden="true"
                          />
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-2 flex gap-2 px-1 text-center sm:gap-3">
                    {insights.recentCycleTrend.map((point) => (
                      <span
                        key={`label-${point.startDate}`}
                        className="flex-1 text-[10px] font-medium whitespace-nowrap text-ink-muted sm:text-[11px]"
                        title={`${point.startDate} → ${point.nextStartDate}`}
                      >
                        {formatShortDate(point.startDate)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {insights.shortestCycleLength !== null &&
                insights.longestCycleLength !== null && (
                  <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-soft pt-3 text-xs text-ink-secondary">
                    <span>
                      Range across all {insights.completedCyclesCount}{' '}
                      completed{' '}
                      {insights.completedCyclesCount === 1 ? 'cycle' : 'cycles'}
                      :{' '}
                      <strong className="font-semibold tabular-nums text-ink">
                        {insights.shortestCycleLength}d –{' '}
                        {insights.longestCycleLength}d
                      </strong>
                    </span>
                    {allCyclesRangeLabel && (
                      <span className="text-[11px] text-ink-muted">
                        {allCyclesRangeLabel}
                      </span>
                    )}
                  </figcaption>
                )}

              <table className="sr-only">
                <caption>Historical cycle lengths</caption>
                <thead>
                  <tr>
                    <th>Start date</th>
                    <th>Next start date</th>
                    <th>Length (days)</th>
                  </tr>
                </thead>
                <tbody>
                  {insights.recentCycleTrend.map((point) => (
                    <tr key={`sr-cycle-${point.startDate}`}>
                      <td>{point.startDate}</td>
                      <td>{point.nextStartDate}</td>
                      <td>{point.lengthDays}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </figure>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-border-strong bg-canvas px-4 py-8 text-center">
              <p className="text-sm font-medium text-ink">
                Needs at least 2 distinct periods
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Ek aur period start date log karne par cycle-length trend yaha
                dikhega.
              </p>
            </div>
          )}
        </Card>

        {/* Period Duration Trends */}
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-medium tracking-tight text-ink">
                Period Duration Trends
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                {insights.periodDurations.length > 0
                  ? `Showing last ${insights.recentDurationTrend.length} of ${insights.periodDurations.length} completed ${
                      insights.periodDurations.length === 1
                        ? 'period'
                        : 'periods'
                    }${durationRangeLabel ? ` · ${durationRangeLabel}` : ''}`
                  : 'Calculated only from periods with a recorded end date'}
              </p>
            </div>
            {insights.ongoingPeriodCount > 0 && (
              <Badge variant="neutral">
                {insights.ongoingPeriodCount} ongoing excluded
              </Badge>
            )}
          </div>

          {insights.recentDurationTrend.length > 0 ? (
            <figure className="mt-6">
              <div className="overflow-x-auto pb-1">
                <div className="min-w-[260px]">
                  <div className="flex h-48 items-end gap-2.5 border-b border-border-soft px-1 pb-2 sm:gap-3">
                    {insights.recentDurationTrend.map((point) => {
                      const heightPercent = Math.max(
                        Math.round(
                          (point.durationDays / maxDurationBarDays) * 100,
                        ),
                        14,
                      )
                      return (
                        <div
                          key={`${point.startDate}-${point.endDate}`}
                          className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                        >
                          <span className="text-xs font-semibold tabular-nums text-ink">
                            {point.durationDays}d
                          </span>
                          <div
                            className="w-full max-w-[44px] rounded-t-xl bg-gradient-to-t from-sage-700 to-sage-300 transition-all"
                            style={{ height: `${heightPercent}%` }}
                            aria-hidden="true"
                          />
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-2 flex gap-2 px-1 text-center sm:gap-3">
                    {insights.recentDurationTrend.map((point) => (
                      <span
                        key={`dur-label-${point.startDate}`}
                        className="flex-1 text-[10px] font-medium whitespace-nowrap text-ink-muted sm:text-[11px]"
                        title={`${point.startDate} – ${point.endDate}`}
                      >
                        {formatShortDate(point.startDate)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <figcaption className="mt-4 border-t border-border-soft pt-3 text-xs text-ink-muted">
                Inclusive calendar days from start date to end date. Ongoing
                periods without an end date are excluded.
              </figcaption>

              <table className="sr-only">
                <caption>Period durations</caption>
                <thead>
                  <tr>
                    <th>Start date</th>
                    <th>End date</th>
                    <th>Duration (days)</th>
                  </tr>
                </thead>
                <tbody>
                  {insights.recentDurationTrend.map((point) => (
                    <tr key={`sr-dur-${point.startDate}`}>
                      <td>{point.startDate}</td>
                      <td>{point.endDate}</td>
                      <td>{point.durationDays}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </figure>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-border-strong bg-canvas px-4 py-8 text-center">
              <p className="text-sm font-medium text-ink">
                No completed durations yet
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Cycle History ya Calendar mein kisi period ka end date add karte
                hi duration trend yaha dikhega.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Section 3: Daily Flow Distribution */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-medium tracking-tight text-ink">
              Daily Flow Distribution
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              {insights.flowLoggedDays > 0
                ? `Based on ${insights.flowLoggedDays} ${
                    insights.flowLoggedDays === 1 ? 'day' : 'days'
                  } with flow explicitly logged${flowRangeLabel ? ` · ${flowRangeLabel}` : ''}`
                : 'Counts only days where flow was explicitly logged in Daily Check-in'}
            </p>
          </div>
          {insights.flowLoggedDays > 0 && insights.flowLoggedDays < 5 && (
            <Badge variant="neutral">Early snapshot</Badge>
          )}
        </div>

        {insights.flowDistribution.length > 0 ? (
          <figure className="mt-5 space-y-3">
            {insights.flowDistribution.map((item) => (
              <div key={item.flow} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">{item.label}</span>
                  <span className="tabular-nums text-ink-secondary">
                    <strong className="font-semibold text-ink">
                      {item.count} {item.count === 1 ? 'day' : 'days'}
                    </strong>{' '}
                    ({item.percent}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className={`h-full rounded-full transition-all ${getFlowBarClass(item.flow)}`}
                    style={{ width: `${Math.max(item.percent, 4)}%` }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            ))}

            <figcaption className="border-t border-border-soft pt-3 text-[11px] leading-relaxed text-ink-muted">
              Unlogged dates are excluded — missing days are never counted as
              &ldquo;No bleeding&rdquo;.
              {insights.legacyOverallFlowCount > 0 &&
                ` (${insights.legacyOverallFlowCount} older overall flow ${
                  insights.legacyOverallFlowCount === 1 ? 'note is' : 'notes are'
                } also excluded from daily counts.)`}
            </figcaption>
          </figure>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-border-strong bg-canvas px-4 py-6 text-center">
            <p className="text-sm font-medium text-ink">
              No daily flow logged yet
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Daily Check-in mein flow select karo — unlogged dates yaha count
              nahi hoti.
            </p>
          </div>
        )}
      </Card>

      {/* Section 4: Mood & Symptom Patterns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Mood Distribution */}
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-medium tracking-tight text-ink">
                Mood Distribution
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                {insights.moodLoggedDays > 0
                  ? `Based on ${insights.moodLoggedDays} ${
                      insights.moodLoggedDays === 1 ? 'day' : 'days'
                    } with mood logged${moodRangeLabel ? ` · ${moodRangeLabel}` : ''}`
                  : 'Log your mood in Daily Check-in to see patterns'}
              </p>
            </div>
          </div>

          {insights.moodDistribution.length > 0 ? (
            <div className="mt-5 space-y-3">
              {insights.moodDistribution.map((item) => (
                <div key={item.mood} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink">{item.label}</span>
                    <span className="tabular-nums text-ink-secondary">
                      <strong className="font-semibold text-ink">
                        {item.count} {item.count === 1 ? 'day' : 'days'}
                      </strong>{' '}
                      ({item.percent}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-lavender-50">
                    <div
                      className="h-full rounded-full bg-plum-600 transition-all"
                      style={{ width: `${Math.max(item.percent, 4)}%` }}
                      aria-hidden="true"
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-border-strong bg-canvas px-4 py-6 text-center">
              <p className="text-sm font-medium text-ink">
                No moods logged yet
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Daily Check-in mein mood select karke save kar sakti ho.
              </p>
            </div>
          )}
        </Card>

        {/* Logged Symptoms — names and logged-day counts ONLY */}
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-medium tracking-tight text-ink">
                Logged Symptoms
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                {insights.symptomLoggedDays > 0
                  ? `Counts across ${insights.symptomLoggedDays} ${
                      insights.symptomLoggedDays === 1 ? 'day' : 'days'
                    } with symptoms logged${symptomRangeLabel ? ` · ${symptomRangeLabel}` : ''}`
                  : 'Log symptoms in Daily Check-in to track counts'}
              </p>
            </div>
          </div>

          {insights.symptomCounts.length > 0 ? (
            <div className="mt-5 space-y-3">
              {insights.symptomCounts.map((item) => {
                const widthPercent = Math.max(
                  Math.round((item.daysCount / maxSymptomDays) * 100),
                  6,
                )
                return (
                  <div key={item.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{item.label}</span>
                      <span className="font-semibold tabular-nums text-ink">
                        {item.daysCount}{' '}
                        {item.daysCount === 1 ? 'day' : 'days'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-blush-50">
                      <div
                        className="h-full rounded-full bg-blush-600 transition-all"
                        style={{ width: `${widthPercent}%` }}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                )
              })}
              <p className="border-t border-border-soft pt-3 text-[11px] text-ink-muted">
                Logged-day counts only — does not imply causes or cycle-phase
                links.
              </p>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-border-strong bg-canvas px-4 py-6 text-center">
              <p className="text-sm font-medium text-ink">
                No symptoms logged yet
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Symptoms select karte hi yaha logged-day counts dikhenge.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Section 5: Estimated Ovulation & Fertile Window (only when enabled in My Profile) */}
      {showOvulationEstimates ? (
        <Card className="border-sage-200 bg-sage-50/70 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LeafSprig className="h-7 w-7 shrink-0" />
              <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
                Estimated Ovulation &amp; Fertile Window
              </h2>
            </div>
            <Badge variant="lavender">Estimated · Not confirmed</Badge>
          </div>

          {ovulationEstimate.estimatedOvulationDate &&
          ovulationEstimate.fertileWindowStartDate &&
          ovulationEstimate.fertileWindowEndDate ? (
            <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <p className="text-ink-secondary">
                Est. Ovulation:{' '}
                <strong className="font-semibold tabular-nums text-ink">
                  {MONTH_DAY_YEAR_FORMATTER.format(
                    new Date(
                      parseDateToUtcMs(
                        ovulationEstimate.estimatedOvulationDate,
                      ),
                    ),
                  )}
                </strong>
              </p>
              <p className="text-ink-secondary">
                Est. Fertile Window:{' '}
                <strong className="font-semibold tabular-nums text-ink">
                  {formatShortDate(ovulationEstimate.fertileWindowStartDate)} –{' '}
                  {MONTH_DAY_YEAR_FORMATTER.format(
                    new Date(
                      parseDateToUtcMs(ovulationEstimate.fertileWindowEndDate),
                    ),
                  )}
                </strong>
              </p>
            </div>
          ) : null}

          <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
            {ovulationEstimate.explanation}
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">
            {ovulationEstimate.disclaimer}
          </p>
        </Card>
      ) : (
        <p className="text-center text-xs text-ink-muted">
          Estimated ovulation &amp; fertile-window info is hidden.{' '}
          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex min-h-[36px] items-center rounded-xl px-1 font-medium text-plum-700 underline-offset-2 hover:underline"
          >
            Update in My Profile
          </button>
        </p>
      )}

      {/* Main disclaimer */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-border-soft bg-surface/85 px-4 py-3 text-xs leading-relaxed text-ink-secondary">
        <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-plum-600" />
        <p>{cycleSummary.disclaimer}</p>
      </div>
    </div>
  )
}
