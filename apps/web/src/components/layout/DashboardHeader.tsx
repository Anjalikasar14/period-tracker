import { Badge } from '../ui/Badge'
import { WhiteBlossom } from '../ui/Botanicals'

type DashboardHeaderProps = {
  displayName: string | null
  dateLabel: string
}

export function DashboardHeader({
  displayName,
  dateLabel,
}: DashboardHeaderProps) {
  const greeting = displayName
    ? `Hey ${displayName}, welcome back ♡`
    : 'Welcome back ♡'

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <WhiteBlossom className="h-6 w-6 shrink-0" />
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
  )
}
