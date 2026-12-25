import { WEEKDAY_LABELS } from '../../data/mockData'
import type { CalendarDayStatus, SampleCalendarMonth } from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'

type PeriodCalendarProps = {
  month: SampleCalendarMonth
  selectedDay: number
  onSelectDay: (day: number) => void
}

function getDayStatus(
  day: number,
  month: SampleCalendarMonth,
): CalendarDayStatus {
  if (month.periodDays.includes(day)) return 'period'
  if (month.estimatedDays.includes(day)) return 'estimated'
  return 'normal'
}

export function PeriodCalendar({
  month,
  selectedDay,
  onSelectDay,
}: PeriodCalendarProps) {
  const leadingBlanks = Array.from({ length: month.firstWeekdayOffset })
  const days = Array.from({ length: month.daysInMonth }, (_, i) => i + 1)

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            Period Calendar
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {month.label} · Select a day to update the check-in panel
          </p>
        </div>
        <Badge variant="neutral">Sample calendar</Badge>
      </div>

      {/* Weekday headers */}
      <div className="mt-6 grid grid-cols-7 gap-2 text-center">
        {WEEKDAY_LABELS.map((label) => (
          <div
            key={label}
            className="pb-1 text-xs font-medium tracking-wide text-ink-muted"
          >
            {label}
          </div>
        ))}

        {/* Empty cells before the 1st of the month */}
        {leadingBlanks.map((_, index) => (
          <div key={`blank-${index}`} aria-hidden="true" />
        ))}

        {/* Calendar day buttons */}
        {days.map((day) => {
          const status = getDayStatus(day, month)
          const isToday = day === month.todayDay
          const isSelected = day === selectedDay

          let cellClasses =
            'bg-surface-muted/40 text-ink hover:bg-surface-muted'

          if (status === 'period') {
            cellClasses =
              'bg-blush-100 text-blush-700 font-semibold hover:bg-blush-200/70'
          } else if (status === 'estimated') {
            cellClasses =
              'border border-dashed border-lavender-300 bg-lavender-50 text-lavender-700 font-medium hover:bg-lavender-100/80'
          }

          if (isSelected) {
            cellClasses += ' ring-2 ring-blush-500 ring-offset-2 ring-offset-surface'
          } else if (isToday) {
            cellClasses += ' ring-2 ring-lavender-400/70'
          }

          const statusDescription =
            status === 'period'
              ? ', sample logged period'
              : status === 'estimated'
                ? ', sample upcoming window'
                : ''

          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelectDay(day)}
              aria-pressed={isSelected}
              aria-label={`December ${day}${isToday ? ', today' : ''}${statusDescription}`}
              className={`relative flex aspect-square items-center justify-center rounded-2xl text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blush-500 ${cellClasses}`}
            >
              <span>{day}</span>
              {isToday && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 h-1 w-1 rounded-full bg-lavender-600"
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border-soft pt-4 text-xs text-ink-secondary">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-blush-200" />
          <span>Sample period day</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full border border-dashed border-lavender-400 bg-lavender-100" />
          <span>Sample upcoming window</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full border-2 border-lavender-400 bg-surface" />
          <span>Today (Dec {month.todayDay})</span>
        </div>
      </div>
    </Card>
  )
}
