import {
  compareDateStrings,
  formatUtcMsToDateString,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { WEEKDAY_LABELS } from '../../data/mockData'
import type {
  CalendarDayStatus,
  CalendarMonth,
  DailyLogEntry,
  DateString,
  EstimatedFertileWindow,
  EstimatedWindow,
  FlowLevel,
} from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'

type PeriodCalendarProps = {
  visibleMonth: CalendarMonth
  todayDate: DateString
  selectedDate: DateString
  periodDates: ReadonlySet<DateString>
  logsByDate: Record<DateString, DailyLogEntry>
  estimatedWindow: EstimatedWindow | null
  estimatedFertileWindow: EstimatedFertileWindow | null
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

const FLOW_ARIA_LABELS: Record<FlowLevel, string> = {
  none: 'No bleeding logged',
  spotting: 'Spotting flow logged',
  light: 'Light flow logged',
  medium: 'Medium flow logged',
  heavy: 'Heavy flow logged',
}

const FLOW_DOT_COUNT: Record<Exclude<FlowLevel, 'none'>, number> = {
  spotting: 1,
  light: 2,
  medium: 3,
  heavy: 4,
}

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

/**
 * Renders flow intensity using dot count (1–4 filled dots) or a hollow circle
 * for explicit "No bleeding", so intensity never relies on colour alone.
 */
function FlowIndicator({ flow }: { flow: FlowLevel }) {
  if (flow === 'none') {
    return (
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full border border-ink-muted bg-transparent"
      />
    )
  }

  const count = FLOW_DOT_COUNT[flow]
  return (
    <span aria-hidden="true" className="flex items-center gap-[2px]">
      {Array.from({ length: count }).map((_, index) => (
        <span
          key={index}
          className="h-1 w-1 rounded-full bg-blush-700"
        />
      ))}
    </span>
  )
}

export function PeriodCalendar({
  visibleMonth,
  todayDate,
  selectedDate,
  periodDates,
  logsByDate,
  estimatedWindow,
  estimatedFertileWindow,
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
          const dailyFlow = logsByDate[dateString]?.flow ?? null
          const isToday = dateString === todayDate
          const isSelected = dateString === selectedDate
          const isEstimatedOvulation =
            estimatedFertileWindow?.ovulationDate === dateString
          const isEstimatedFertile =
            estimatedFertileWindow !== null &&
            compareDateStrings(dateString, estimatedFertileWindow.startDate) >=
              0 &&
            compareDateStrings(dateString, estimatedFertileWindow.endDate) <= 0

          let cellClasses =
            'bg-surface-muted/45 text-ink hover:bg-surface-muted'

          if (status === 'period') {
            cellClasses =
              'bg-blush-100/80 text-blush-700 font-semibold hover:bg-blush-200/75'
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

          const ariaParts: string[] = [
            FULL_DAY_ARIA_FORMATTER.format(
              new Date(parseDateToUtcMs(dateString)),
            ),
          ]
          if (isToday) ariaParts.push('today')
          if (status === 'period') {
            ariaParts.push('within logged period range')
          } else if (status === 'estimated') {
            ariaParts.push(
              estimatedWindow?.fallbackSource === 'preference'
                ? 'preference-based starting window'
                : estimatedWindow?.fallbackSource === 'default'
                  ? 'default estimate window'
                  : 'estimated upcoming window',
            )
          }
          if (dailyFlow !== null) {
            ariaParts.push(FLOW_ARIA_LABELS[dailyFlow])
          }
          if (isEstimatedOvulation) {
            ariaParts.push('estimated ovulation day, not confirmed')
          } else if (isEstimatedFertile) {
            ariaParts.push('estimated fertile window, not confirmed')
          }

          return (
            <button
              key={dateString}
              type="button"
              onClick={() => onSelectDate(dateString)}
              aria-pressed={isSelected}
              aria-label={ariaParts.join(', ')}
              title={
                dailyFlow !== null ? FLOW_ARIA_LABELS[dailyFlow] : undefined
              }
              className={`relative flex aspect-square min-h-[40px] flex-col items-center justify-center rounded-2xl text-sm tabular-nums transition ${cellClasses}`}
            >
              {isEstimatedFertile && (
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ${
                    isEstimatedOvulation
                      ? 'bg-plum-700 ring-2 ring-lavender-200'
                      : 'bg-lavender-400'
                  }`}
                />
              )}
              <span className={dailyFlow !== null ? '-translate-y-0.5' : ''}>
                {dayNumber}
              </span>
              {dailyFlow !== null && (
                <span className="absolute bottom-1.5 flex items-center justify-center">
                  <FlowIndicator flow={dailyFlow} />
                </span>
              )}
              {isToday && dailyFlow === null && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 h-1 w-1 rounded-full bg-plum-600"
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Legend distinguishing period range vs actual daily flow intensity */}
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-soft pt-4 text-xs text-ink-secondary">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-blush-200" />
          <span>Period range</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full border border-dashed border-lavender-400 bg-lavender-100" />
          <span>
            {estimatedWindow?.fallbackSource === 'preference'
              ? 'Preference window'
              : estimatedWindow?.fallbackSource === 'default'
                ? 'Default window'
                : 'Estimated window'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full border-2 border-lavender-400 bg-surface" />
          <span>Today ({todayShortLabel})</span>
        </div>
        <div className="flex items-center gap-2">
          <FlowIndicator flow="none" />
          <span>No bleeding</span>
        </div>
        <div className="flex items-center gap-1.5">
          <FlowIndicator flow="spotting" />
          <span className="text-[11px] text-ink-muted">1</span>
          <FlowIndicator flow="light" />
          <span className="text-[11px] text-ink-muted">2</span>
          <FlowIndicator flow="medium" />
          <span className="text-[11px] text-ink-muted">3</span>
          <FlowIndicator flow="heavy" />
          <span className="text-[11px] text-ink-muted">4 dots: flow</span>
        </div>
        {estimatedFertileWindow && (
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-lavender-400" />
            <span>Est. fertile window</span>
            <span className="h-2 w-2 rounded-full bg-plum-700 ring-2 ring-lavender-200" />
            <span>Est. ovulation (not confirmed)</span>
          </div>
        )}
      </div>
    </Card>
  )
}
