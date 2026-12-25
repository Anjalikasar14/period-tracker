import {
  compareDateStrings,
  formatUtcMsToDateString,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { WEEKDAY_LABELS } from '../../data/mockData'
import type {
  CalendarDayStatus,
  CalendarMonth,
  DateString,
  EstimatedWindow,
} from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'

type PeriodCalendarProps = {
  visibleMonth: CalendarMonth
  todayDate: DateString
  selectedDate: DateString
  periodDates: ReadonlySet<DateString>
  estimatedWindow: EstimatedWindow | null
  onSelectDate: (date: DateString) => void
  onPrevMonth: () => void
  onNextMonth: () => void
}

const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const FULL_DAY_ARIA_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

const SHORT_TODAY_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

function getDayStatus(
  date: DateString,
  periodDates: ReadonlySet<DateString>,
  estimatedWindow: EstimatedWindow | null,
): CalendarDayStatus {
  if (periodDates.has(date)) return 'period'

  if (
    estimatedWindow !== null &&
    compareDateStrings(date, estimatedWindow.startDate) >= 0 &&
    compareDateStrings(date, estimatedWindow.endDate) <= 0
  ) {
    return 'estimated'
  }

  return 'normal'
}

function buildMonthDates(month: CalendarMonth): {
  label: string
  firstWeekdayOffset: number
  dates: { dateString: DateString; dayNumber: number }[]
} {
  const firstDayMs = Date.UTC(month.year, month.monthIndex, 1)
  const daysInMonth = new Date(
    Date.UTC(month.year, month.monthIndex + 1, 0),
  ).getUTCDate()

  // Convert JS weekday (0 = Sun ... 6 = Sat) to Monday-first offset (0 = Mon ... 6 = Sun).
  const firstWeekdayOffset = (new Date(firstDayMs).getUTCDay() + 6) % 7

  const dates = Array.from({ length: daysInMonth }, (_, index) => {
    const dayNumber = index + 1
    const dateString = formatUtcMsToDateString(
      Date.UTC(month.year, month.monthIndex, dayNumber),
    )
    return { dateString, dayNumber }
  })

  return {
    label: MONTH_LABEL_FORMATTER.format(new Date(firstDayMs)),
    firstWeekdayOffset,
    dates,
  }
}

export function PeriodCalendar({
  visibleMonth,
  todayDate,
  selectedDate,
  periodDates,
  estimatedWindow,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
}: PeriodCalendarProps) {
  const { label, firstWeekdayOffset, dates } = buildMonthDates(visibleMonth)
  const leadingBlanks = Array.from({ length: firstWeekdayOffset })
  const todayShortLabel = SHORT_TODAY_FORMATTER.format(
    new Date(parseDateToUtcMs(todayDate)),
  )

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-medium tracking-tight text-ink">
            Period Calendar
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            {label} · Koi bhi date tap karke check-in karo
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="neutral">
            {estimatedWindow?.fallbackSource === 'preference'
              ? 'Setup preference'
              : estimatedWindow?.fallbackSource === 'default'
                ? 'Default estimate'
                : estimatedWindow
                  ? 'Estimated window'
                  : 'No estimate yet'}
          </Badge>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrevMonth}
              aria-label="Previous month"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-soft bg-surface text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              aria-label="Next month"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-soft bg-surface text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Weekday headers */}
      <div className="mt-6 grid grid-cols-7 gap-1.5 text-center sm:gap-2">
        {WEEKDAY_LABELS.map((weekday) => (
          <div
            key={weekday}
            className="pb-1.5 text-[11px] font-medium tracking-wider text-ink-muted uppercase"
          >
            {weekday}
          </div>
        ))}

        {/* Empty cells before the 1st of the month */}
        {leadingBlanks.map((_, index) => (
          <div
            key={`${visibleMonth.year}-${visibleMonth.monthIndex}-blank-${index}`}
            aria-hidden="true"
          />
        ))}

        {/* Calendar day buttons keyed by canonical YYYY-MM-DD */}
        {dates.map(({ dateString, dayNumber }) => {
          const status = getDayStatus(
            dateString,
            periodDates,
            estimatedWindow,
          )
          const isToday = dateString === todayDate
          const isSelected = dateString === selectedDate

          let cellClasses =
            'bg-surface-muted/45 text-ink hover:bg-surface-muted'

          if (status === 'period') {
            cellClasses =
              'bg-blush-100 text-blush-700 font-semibold hover:bg-blush-200/80'
          } else if (status === 'estimated') {
            cellClasses =
              'border border-dashed border-lavender-300 bg-lavender-50 text-plum-700 font-medium hover:bg-lavender-100'
          }

          if (isSelected) {
            cellClasses +=
              ' ring-2 ring-blush-600 ring-offset-2 ring-offset-surface'
          } else if (isToday) {
            cellClasses += ' ring-2 ring-lavender-400'
          }

          const ariaDate = FULL_DAY_ARIA_FORMATTER.format(
            new Date(parseDateToUtcMs(dateString)),
          )
          const statusDescription =
            status === 'period'
              ? ', logged period day'
              : status === 'estimated'
                ? estimatedWindow?.fallbackSource === 'preference'
                  ? ', preference-based starting window'
                  : estimatedWindow?.fallbackSource === 'default'
                    ? ', default estimate window'
                    : ', estimated upcoming window'
                : ''

          return (
            <button
              key={dateString}
              type="button"
              onClick={() => onSelectDate(dateString)}
              aria-pressed={isSelected}
              aria-label={`${ariaDate}${isToday ? ', today' : ''}${statusDescription}`}
              className={`relative flex aspect-square min-h-[38px] items-center justify-center rounded-2xl text-sm tabular-nums transition ${cellClasses}`}
            >
              <span>{dayNumber}</span>
              {isToday && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 h-1.5 w-1.5 rounded-full bg-plum-600"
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
          <span>Logged period day</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full border border-dashed border-lavender-400 bg-lavender-100" />
          <span>
            {estimatedWindow?.fallbackSource === 'preference'
              ? 'Preference-based window'
              : estimatedWindow?.fallbackSource === 'default'
                ? 'Default estimate window'
                : 'Estimated window'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full border-2 border-lavender-400 bg-surface" />
          <span>Today ({todayShortLabel})</span>
        </div>
      </div>
    </Card>
  )
}
