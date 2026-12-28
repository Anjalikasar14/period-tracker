import { Badge } from '../ui/Badge'
import { SparkleDoodle, WhiteBlossom } from '../ui/Botanicals'

type DashboardHeaderProps = {
  displayName: string | null
  dateLabel: string
  onOpenWelcomeTour?: () => void
  onQuickLogPeriod?: () => void
}

export function DashboardHeader({
  displayName,
  dateLabel,
  onOpenWelcomeTour,
  onQuickLogPeriod,
}: DashboardHeaderProps) {
  const greeting = displayName
    ? `Hey ${displayName}, welcome back ♡`
    : 'Welcome back ♡'

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <WhiteBlossom className="h-6 w-6 shrink-0" />
          <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">
            {dateLabel}
          </p>
          <Badge variant="lavender">Local · Unencrypted</Badge>
        </div>
        <div className="flex items-center gap-2">
          <h1 className="font-serif text-[28px] leading-tight font-medium tracking-tight text-burgundy-700 sm:text-[36px]">
            {greeting}
          </h1>
          <SparkleDoodle className="hidden h-7 w-7 shrink-0 sm:block" />
        </div>
        <p className="text-sm leading-relaxed text-ink-secondary">
          A new day to check in with yourself ♡{' '}
          <span className="text-ink-muted">
            Your cycle, your space, your pace.
          </span>
        </p>
      </div>

      {(onOpenWelcomeTour || onQuickLogPeriod) && (
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {onOpenWelcomeTour && (
            <button
              type="button"
              onClick={onOpenWelcomeTour}
              className="min-h-[38px] rounded-full border border-border-soft bg-surface/90 px-4 py-1.5 text-xs font-medium text-ink-secondary transition hover:border-sage-300 hover:bg-sage-50 hover:text-sage-800"
            >
              Take the tour
            </button>
          )}
          {onQuickLogPeriod && (
            <button
              type="button"
              onClick={onQuickLogPeriod}
              className="min-h-[38px] rounded-full bg-petal-pink/85 px-4 py-1.5 text-xs font-semibold text-burgundy-700 ring-1 ring-dusty-200 transition hover:bg-dusty-100"
            >
              Quick check-in
            </button>
          )}
        </div>
      )}
    </div>
  )
}
