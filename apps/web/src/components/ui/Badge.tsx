import type { ReactNode } from 'react'

type BadgeVariant = 'blush' | 'lavender' | 'butter' | 'neutral'

type BadgeProps = {
  children: ReactNode
  variant?: BadgeVariant
  className?: string
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  blush: 'bg-dusty-100 text-burgundy-700 border border-dusty-200',
  lavender: 'bg-sage-100 text-sage-800 border border-sage-200',
  butter: 'bg-butter-100 text-butter-800 border border-butter-200',
  neutral: 'bg-surface-muted text-ink-secondary border border-border-soft',
}

export function Badge({
  children,
  variant = 'neutral',
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium tracking-wide ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  )
}
