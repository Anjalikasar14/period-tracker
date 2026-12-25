import type { CycleOverviewData } from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { InfoIcon } from '../ui/Icons'

type CycleOverviewCardProps = {
  data: CycleOverviewData
}

export function CycleOverviewCard({ data }: CycleOverviewCardProps) {
  const progressRatio = Math.min(data.cycleDay / data.typicalCycleLength, 1)
  const radius = 56
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference * (1 - progressRatio)

  return (
    <Card className="overflow-hidden bg-gradient-to-br from-surface via-blush-50/45 to-lavender-50/60 p-6 sm:p-7">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        {/* Left: Calm SVG cycle progress ring */}
        <div className="flex items-center gap-5 sm:gap-6">
          <div className="relative flex h-32 w-32 shrink-0 items-center justify-center sm:h-36 sm:w-36">
            <svg
              viewBox="0 0 140 140"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label={`Sample cycle day ${data.cycleDay} of ${data.typicalCycleLength}`}
            >
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="var(--color-blush-100)"
                strokeWidth="12"
              />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="url(#cycleRingGradient)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
              <defs>
                <linearGradient
                  id="cycleRingGradient"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="var(--color-blush-400)" />
                  <stop offset="100%" stopColor="var(--color-lavender-400)" />
                </linearGradient>
              </defs>
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
                Sample Day
              </span>
              <span className="text-3xl font-semibold tracking-tight text-ink">
                {data.cycleDay}
              </span>
              <span className="text-xs text-ink-muted">
                of {data.typicalCycleLength}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="blush">{data.samplePhaseLabel}</Badge>
              <Badge variant="neutral">Not a prediction</Badge>
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Sample Cycle Overview
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-ink-secondary">
              {data.nextStepLabel}.
            </p>
          </div>
        </div>

        {/* Right: Placeholder summary tiles */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:w-[390px] md:grid-cols-1 lg:w-[420px] lg:grid-cols-3">
          <div className="rounded-2xl border border-border-soft bg-surface/90 p-3.5">
            <p className="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
              Sample Length
            </p>
            <p className="mt-1 text-lg font-semibold text-ink">
              {data.typicalCycleLength} days
            </p>
          </div>

          <div className="rounded-2xl border border-border-soft bg-surface/90 p-3.5">
            <p className="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
              Sample Period
            </p>
            <p className="mt-1 text-lg font-semibold text-ink">
              {data.typicalPeriodLength} days
            </p>
          </div>

          <div className="rounded-2xl border border-lavender-200/80 bg-lavender-50/75 p-3.5">
            <p className="text-[11px] font-medium tracking-wide text-lavender-700 uppercase">
              Sample Window
            </p>
            <p className="mt-1 text-sm font-semibold leading-snug text-ink">
              {data.sampleWindowLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Explicit sample-data notice */}
      <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-border-soft bg-surface/80 px-4 py-3 text-xs leading-relaxed text-ink-secondary">
        <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-lavender-600" />
        <p>{data.disclaimer}</p>
      </div>
    </Card>
  )
}
