import type { ReactNode } from 'react'

type CardProps = {
  children: ReactNode
  className?: string
  ariaLabel?: string
  ariaLabelledBy?: string
}

export function Card({
  children,
  className = '',
  ariaLabel,
  ariaLabelledBy,
}: CardProps) {
  const classes = `rounded-[28px] border border-border-soft bg-surface shadow-card ${className}`

  if (ariaLabel || ariaLabelledBy) {
    return (
      <section
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={classes}
      >
        {children}
      </section>
    )
  }

  return <div className={classes}>{children}</div>
}
