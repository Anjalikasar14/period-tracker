import { parseDateToUtcMs } from '@period-tracker/shared'
import type {
  CycleConfidence,
  CycleSummary,
  DateString,
  FallbackSource,
} from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { BotanicalCorner, FloralCluster, RibbonTape } from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { InfoIcon } from '../ui/Icons'

type CycleOverviewCardProps = {
  summary: CycleSummary
  showOvulationEstimates: boolean
  onHideOvulationEstimates: () => void
}

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

function formatShortDate(date: DateString): string {
  return SHORT_DATE_FORMATTER.format(new Date(parseDateToUtcMs(date)))
}

function getConfidenceBadge(
  confidence: CycleConfidence,
  fallbackSource: FallbackSource,
): { label: string; variant: 'blush' | 'lavender' | 'neutral' } {
  if (confidence === 'insufficient') {
    return { label: 'Starting fresh', variant: 'neutral' }
  }
  if (fallbackSource === 'preference') {
    return { label: 'Preference · Low confidence', variant: 'lavender' }
  }
  if (fallbackSource === 'default') {
    return { label: 'Default · Rough idea only', variant: 'lavender' }
  }
  if (confidence === 'high') {
    return { label: 'Consistent (history only)', variant: 'blush' }
  }
  if (confidence === 'medium') {
    return { label: 'Medium confidence', variant: 'lavender' }
  }
  return { label: 'Low confidence', variant: 'neutral' }
}

export function CycleOverviewCard({
  summary,
  showOvulationEstimates,
  onHideOvulationEstimates,
}: CycleOverviewCardProps) {
  const { nextPeriodEstimate, ovulationEstimate } = summary
  const {
    confidence,
    usedFallbackDefault,
    fallbackSource,
    estimatedCycleLength,
    windowStartDate,
    windowEndDate,
    explanation,
  } = nextPeriodEstimate

  const hasCycleDay = summary.currentCycleDay !== null
  const ringDenominator = estimatedCycleLength ?? 28
  const progressRatio =
    hasCycleDay && summary.currentCycleDay !== null && ringDenominator > 0
      ? Math.min(summary.currentCycleDay / ringDenominator, 1)
      : 0

  const radius = 56
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference * (1 - progressRatio)

  const confidenceBadge = getConfidenceBadge(confidence, fallbackSource)

  const windowLabel =
    windowStartDate && windowEndDate
      ? `${formatShortDate(windowStartDate)} – ${formatShortDate(windowEndDate)}`
      : '—'

  const cycleLengthLabel =
    fallbackSource === 'preference'
      ? `${estimatedCycleLength ?? '—'}d (pref)`
      : usedFallbackDefault
        ? `${estimatedCycleLength ?? '—'}d (default)`
        : summary.averageCycleLength !== null
          ? `${summary.averageCycleLength} days`
          : '—'

  const cycleLengthTileTitle =
    fallbackSource === 'preference'
      ? 'Usual Preference'
      : usedFallbackDefault
        ? 'Default Length'
        : summary.cycles.length === 1
          ? 'Recorded cycle length'
          : 'Avg Cycle Length'

  const windowTileTitle =
    fallbackSource === 'preference'
      ? 'Starting Window'
      : usedFallbackDefault
        ? 'Default Window'
        : 'Est. Window'

  const heroTitle =
    confidence === 'insufficient'
      ? 'Getting to know your body'
      : fallbackSource === 'preference'
        ? 'Building your real history'
        : usedFallbackDefault
          ? 'Just getting started'
          : 'Your cycle, your pace'

  const friendlySubcopy =
    confidence === 'insufficient'
      ? 'Jab ready ho, apna pehla period log karo — one cycle at a time, no pressure.'
      : explanation

  return (
    <Card className="relative overflow-hidden bg-gradient-to-br from-surface via-dusty-50/70 to-sage-50/50 p-5 sm:p-8">
      {/* Subtle scrapbook washi tape detail on desktop */}
      <RibbonTape
        tone="pink"
        className="pointer-events-none absolute -top-1 left-8 hidden h-3.5 w-20 -rotate-2 opacity-80 sm:block"
      />
      {/* Hand-drawn curving sage & rose-pop botanical flourish */}
      <BotanicalCorner className="pointer-events-none absolute -top-1 right-0 hidden h-28 w-36 opacity-85 sm:block" />

      <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
        {/* Left: Calm editorial SVG cycle ring */}
        <div className="flex min-w-0 flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:gap-6 sm:text-left">
          <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
            {confidence === 'insufficient' ? (
              <div className="flex h-full w-full flex-col items-center justify-center rounded-full border-2 border-dashed border-sage-300 bg-dusty-50/65">
                <FloralCluster className="h-20 w-24" />
                <span className="mt-0.5 text-[10px] font-medium tracking-wider text-ink-muted uppercase">
                  Ready anytime
                </span>
              </div>
            ) : (
              <>
                <svg
                  viewBox="0 0 140 140"
                  className="h-full w-full -rotate-90"
                  role="img"
                  aria-label={
                    hasCycleDay && estimatedCycleLength !== null
                      ? `Cycle day ${summary.currentCycleDay} of ${usedFallbackDefault ? 'default ' : 'estimated '}${estimatedCycleLength}`
                      : 'No cycle logged yet'
                  }
                >
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="var(--color-dusty-100)"
                    strokeWidth="10"
                  />
                  {progressRatio > 0 && (
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="url(#cycleRingGradient)"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                    />
                  )}
                  <defs>
                    <linearGradient
                      id="cycleRingGradient"
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="var(--color-berry-crush)" />
                      <stop offset="55%" stopColor="var(--color-rose-pop)" />
                      <stop offset="100%" stopColor="var(--color-sage-dream)" />
                    </linearGradient>
                  </defs>
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
                    {hasCycleDay ? 'Cycle Day' : 'Day'}
                  </span>
                  <span className="font-serif text-4xl leading-none font-medium tracking-tight text-burgundy-700">
                    {hasCycleDay ? summary.currentCycleDay : '—'}
                  </span>
                  <span className="mt-1 text-[11px] text-ink-muted">
                    {hasCycleDay && estimatedCycleLength !== null
                      ? usedFallbackDefault
                        ? `default ${estimatedCycleLength}d`
                        : `of ~${estimatedCycleLength}`
                      : 'log anytime'}
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <Badge variant={confidenceBadge.variant}>
                {confidenceBadge.label}
              </Badge>
              {usedFallbackDefault && (
                <Badge variant="neutral">Rough idea only</Badge>
              )}
            </div>
            <h2 className="font-serif text-2xl leading-snug font-medium tracking-tight text-burgundy-700">
              {heroTitle}
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-ink-secondary">
              {friendlySubcopy}
            </p>
          </div>
        </div>

        {/* Right: Calm summary tiles — stacks cleanly below xl to prevent tablet/laptop squeeze */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:w-[420px] xl:shrink-0">
          <div className="rounded-2xl border border-border-soft bg-surface/95 p-4">
            <p className="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
              {cycleLengthTileTitle}
            </p>
            <p className="mt-1.5 text-lg font-semibold tabular-nums text-burgundy-700">
              {cycleLengthLabel}
            </p>
          </div>

          <div className="rounded-2xl border border-dusty-200 bg-dusty-50/90 p-4">
            <p className="text-[11px] font-medium tracking-wide text-burgundy-700 uppercase">
              Periods Logged
            </p>
            <p className="mt-1.5 text-lg font-semibold tabular-nums text-burgundy-700">
              {summary.validPeriods.length}
            </p>
          </div>

          <div className="rounded-2xl border border-sage-200 bg-sage-50/90 p-4">
            <p className="text-[11px] font-medium tracking-wide text-sage-800 uppercase">
              {windowTileTitle}
            </p>
            <p className="mt-1.5 text-sm leading-snug font-semibold tabular-nums text-ink">
              {windowLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Secondary estimated ovulation & fertile-window strip (user-hideable) */}
      {showOvulationEstimates && ovulationEstimate.confidence !== 'insufficient' && (
        <div className="mt-4 rounded-2xl border border-lavender-200 bg-lavender-50/75 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold tracking-wider text-plum-700 uppercase">
                Estimated Ovulation &amp; Fertile Window
              </p>
              <Badge variant="lavender">Estimated · Not confirmed</Badge>
            </div>
            <button
              type="button"
              onClick={onHideOvulationEstimates}
              aria-label="Hide estimated ovulation and fertile window"
              className="inline-flex min-h-[36px] shrink-0 items-center rounded-xl px-2 text-xs font-medium text-plum-700 underline-offset-2 hover:underline"
            >
              Hide
            </button>
          </div>

          {ovulationEstimate.estimatedOvulationDate &&
          ovulationEstimate.fertileWindowStartDate &&
          ovulationEstimate.fertileWindowEndDate ? (
            <div className="mt-2.5 flex flex-wrap items-baseline gap-x-6 gap-y-1.5 text-sm">
              <p className="text-ink-secondary">
                Est. Ovulation:{' '}
                <strong className="font-semibold tabular-nums text-ink">
                  {formatShortDate(ovulationEstimate.estimatedOvulationDate)}
                </strong>
              </p>
              <p className="text-ink-secondary">
                Est. Fertile Window:{' '}
                <strong className="font-semibold tabular-nums text-ink">
                  {formatShortDate(ovulationEstimate.fertileWindowStartDate)} –{' '}
                  {formatShortDate(ovulationEstimate.fertileWindowEndDate)}
                </strong>
              </p>
            </div>
          ) : null}

          <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
            {ovulationEstimate.explanation}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            {ovulationEstimate.disclaimer}
          </p>
        </div>
      )}

      {/* Honest non-contraception / estimate disclaimer from shared engine */}
      <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-border-soft bg-surface/85 px-4 py-3 text-xs leading-relaxed text-ink-secondary">
        <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-plum-600" />
        <p>{summary.disclaimer}</p>
      </div>
    </Card>
  )
}
