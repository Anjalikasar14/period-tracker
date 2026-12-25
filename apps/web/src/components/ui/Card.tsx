import type { ReactNode } from 'react'

type CardProps = {
  children: ReactNode
  className?: string
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <section
      className={`rounded-[28px] border border-border-soft bg-surface shadow-card ${className}`}
    >
      {children}
    </section>
  )
}
