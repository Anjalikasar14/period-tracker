import type { ReactNode } from 'react'

type BadgeVariant = 'blush' | 'lavender' | 'neutral'

type BadgeProps = {
  children: ReactNode
  variant?: BadgeVariant
  className?: string
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  blush: 'bg-blush-50 text-blush-700 border border-blush-200/70',
  lavender: 'bg-lavender-50 text-lavender-700 border border-lavender-200/80',
  neutral: 'bg-surface-muted text-ink-secondary border border-border-soft',
}

export function Badge({
  children,
  variant = 'neutral',
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium tracking-wide ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  )
}
