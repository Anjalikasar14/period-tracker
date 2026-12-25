import { Badge } from '../ui/Badge'
import { ButterBlossom } from '../ui/Botanicals'
import { PlusIcon } from '../ui/Icons'

type DashboardHeaderProps = {
  displayName: string | null
  dateLabel: string
  onOpenLogPeriod: () => void
}

export function DashboardHeader({
  displayName,
  dateLabel,
  onOpenLogPeriod,
}: DashboardHeaderProps) {
  const greeting = displayName
    ? `Hey ${displayName}, welcome back ♡`
    : 'Welcome back ♡'

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <ButterBlossom className="h-6 w-6 shrink-0" />
          <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">
            {dateLabel}
          </p>
          <Badge variant="lavender">Local · Unencrypted</Badge>
        </div>
        <h1 className="font-serif text-[28px] leading-tight font-medium tracking-tight text-burgundy-700 sm:text-[36px]">
          {greeting}
        </h1>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Let&apos;s check in with your body. No rush, no pressure.
        </p>
      </div>

      <button
        type="button"
        onClick={onOpenLogPeriod}
        className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-burgundy-700 px-6 py-3 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 active:scale-[0.99] sm:w-auto sm:shrink-0"
      >
        <PlusIcon className="h-4 w-4" />
        <span>Log Period</span>
      </button>
    </div>
  )
}
