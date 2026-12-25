import { Badge } from '../ui/Badge'
import { PlusIcon } from '../ui/Icons'

type DashboardHeaderProps = {
  userName: string
  dateLabel: string
  onOpenLogPeriod: () => void
}

export function DashboardHeader({
  userName,
  dateLabel,
  onOpenLogPeriod,
}: DashboardHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-sm font-medium text-ink-muted">{dateLabel}</p>
          <Badge variant="lavender">Local Storage · Unencrypted</Badge>
        </div>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Welcome back, {userName}
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          A calm overview of your recorded cycle history and daily check-in.
        </p>
      </div>

      <button
        type="button"
        onClick={onOpenLogPeriod}
        className="inline-flex items-center justify-center gap-2 self-start rounded-2xl bg-blush-500 px-5 py-3 text-sm font-semibold text-white shadow-soft transition hover:bg-blush-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blush-500 active:scale-[0.99] sm:self-auto"
      >
        <PlusIcon className="h-4 w-4" />
        <span>Log Period</span>
      </button>
    </div>
  )
}
