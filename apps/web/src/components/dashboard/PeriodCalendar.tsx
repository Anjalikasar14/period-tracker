import {
  addDays,
  compareDateStrings,
  formatUtcMsToDateString,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { WEEKDAY_LABELS } from '../../data/mockData'
import { useInlineConfirmFocus } from '../../hooks/useDialogFocus'
import {
  formatPeriodRange,
  type PeriodSelectionDiff,
} from '../../lib/periodSelection'
import type {
  CalendarDayStatus,
  CalendarMonth,
  DailyLogEntry,
  DateString,
  EstimatedFertileWindow,
  EstimatedWindow,
  FlowLevel,
  PeriodDayRole,
} from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { DaisySprig } from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { CheckIcon, InfoIcon, PlusIcon } from '../ui/Icons'

type PeriodSelectionModeProps = {
  draftDates: readonly DateString[]
  pendingDiff: PeriodSelectionDiff | null
  error: string | null
  onToggleDate: (date: DateString) => void
  onCancel: () => void
  onRequestSave: () => void
  onConfirmSave: () => void
  onDismissConfirm: () => void
}

type PeriodCalendarProps = {
  visibleMonth: CalendarMonth
  todayDate: DateString
  selectedDate: DateString
  periodDates: ReadonlySet<DateString>
  periodDayRoles: ReadonlyMap<DateString, PeriodDayRole>
  logsByDate: Record<DateString, DailyLogEntry>
  estimatedWindow: EstimatedWindow | null
  estimatedFertileWindow: EstimatedFertileWindow | null
  onSelectDate: (date: DateString) => void
  onPrevMonth: () => void
  onNextMonth: () => void
  onGoToToday: () => void
  onStartLogPeriod?: () => void
  selectionMode?: PeriodSelectionModeProps | null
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

const PERIOD_ROLE_ARIA: Record<PeriodDayRole, string> = {
  start: 'period start date',
  end: 'period end date',
  single: 'period start and end date',
  middle: 'period day',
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
        <span key={index} className="h-1 w-1 rounded-full bg-blush-700" />
      ))}
    </span>
  )
}

export function PeriodCalendar({
  visibleMonth,
  todayDate,
  selectedDate,
  periodDates,
  periodDayRoles,
  logsByDate,
  estimatedWindow,
  estimatedFertileWindow,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onGoToToday,
  onStartLogPeriod,
  selectionMode = null,
}: PeriodCalendarProps) {
  const { label, firstWeekdayOffset, dates } = buildMonthDates(visibleMonth)
  const leadingBlanks = Array.from({ length: firstWeekdayOffset })
  const todayShortLabel = SHORT_TODAY_FORMATTER.format(
    new Date(parseDateToUtcMs(todayDate)),
  )

  const todayParsed = new Date(parseDateToUtcMs(todayDate))
  const isViewingCurrentMonth =
    visibleMonth.year === todayParsed.getUTCFullYear() &&
    visibleMonth.monthIndex === todayParsed.getUTCMonth()

  const isSelecting = selectionMode !== null
  const draftDateSet = new Set(selectionMode?.draftDates ?? [])
  const sortedDraftDates = selectionMode?.draftDates ?? []
  const pendingDiff = selectionMode?.pendingDiff ?? null
  const keepEditingRef = useRef<HTMLButtonElement | null>(null)

  const onCancelRef = useRef(selectionMode?.onCancel)
  useEffect(() => {
    onCancelRef.current = selectionMode?.onCancel
  }, [selectionMode?.onCancel])

  useInlineConfirmFocus({
    isOpen: isSelecting && pendingDiff !== null,
    focusRef: keepEditingRef,
    onCancel: () => selectionMode?.onDismissConfirm(),
  })

  useEffect(() => {
    if (!isSelecting || pendingDiff !== null) return
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancelRef.current?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSelecting, pendingDiff])

  const dayButtonRefs = useRef<Map<DateString, HTMLButtonElement>>(new Map())
  const [rovingFocusDate, setRovingFocusDate] = useState<DateString | null>(
    null,
  )

  const hasDateInMonth = (candidate: DateString | null) =>
    candidate !== null && dates.some((item) => item.dateString === candidate)

  // Roving tabindex target: keeps a single Tab stop inside the month grid.
  const activeTabStopDate: DateString = hasDateInMonth(rovingFocusDate)
    ? rovingFocusDate!
    : hasDateInMonth(selectedDate)
      ? selectedDate
      : hasDateInMonth(todayDate)
        ? todayDate
        : (dates[0]?.dateString ?? todayDate)

  function handleDayKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let targetIndex: number
    const col = (firstWeekdayOffset + index) % 7

    switch (event.key) {
      case 'ArrowLeft':
        targetIndex = index - 1
        break
      case 'ArrowRight':
        targetIndex = index + 1
        break
      case 'ArrowUp':
        targetIndex = index - 7
        break
      case 'ArrowDown':
        targetIndex = index + 7
        break
      case 'Home':
        targetIndex = Math.max(0, index - col)
        break
      case 'End':
        targetIndex = Math.min(dates.length - 1, index + (6 - col))
        break
      default:
        return
    }

    event.preventDefault()

    const clamped = Math.max(0, Math.min(dates.length - 1, targetIndex))
    const targetDate = dates[clamped]?.dateString
    if (!targetDate) return

    setRovingFocusDate(targetDate)
    dayButtonRefs.current.get(targetDate)?.focus()
  }

  return (
    <Card className="p-3.5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <DaisySprig className="hidden h-10 w-10 shrink-0 sm:block" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
                Period Calendar
              </h2>
              {isSelecting && (
                <Badge variant="blush">Selecting period dates</Badge>
              )}
            </div>
            <p
              aria-live="polite"
              className="mt-0.5 text-sm text-ink-muted"
            >
              {isSelecting
                ? `${label} · Tap dates to tick or untick, then Save`
                : `${label} · Koi bhi date tap karke check-in karo`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isSelecting && onStartLogPeriod && (
            <button
              type="button"
              onClick={onStartLogPeriod}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-burgundy-700 px-4 py-2 text-xs font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 active:scale-[0.99]"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Log Period</span>
            </button>
          )}

          {!isSelecting && (
            <Badge variant="neutral">
              {estimatedWindow?.fallbackSource === 'preference'
                ? 'Setup preference'
                : estimatedWindow?.fallbackSource === 'default'
                  ? 'Default estimate'
                  : estimatedWindow
                    ? 'Estimated window'
                    : 'No estimate yet'}
            </Badge>
          )}

          <button
            type="button"
            onClick={onGoToToday}
            disabled={isViewingCurrentMonth && selectedDate === todayDate}
            aria-label={`Jump to today, ${todayShortLabel}`}
            className="min-h-[38px] rounded-xl border border-border-soft bg-surface px-3 text-xs font-medium text-ink-secondary transition hover:border-lavender-300 hover:bg-lavender-50 hover:text-plum-700 disabled:cursor-default disabled:opacity-50 disabled:hover:border-border-soft disabled:hover:bg-surface disabled:hover:text-ink-secondary"
          >
            Today
          </button>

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
      <div
        role="group"
        aria-label={`${label} calendar dates. Use arrow keys to move between days.`}
        className="mt-5 grid grid-cols-7 gap-1 text-center sm:mt-6 sm:gap-2"
      >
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
        {dates.map(({ dateString, dayNumber }, index) => {
          const status = getDayStatus(
            dateString,
            periodDates,
            estimatedWindow,
          )
          const periodRole = periodDayRoles.get(dateString) ?? null
          const dayLog = logsByDate[dateString]
          const dailyFlow = dayLog?.flow ?? null
          const hasMoodLogged = dayLog?.mood !== null && dayLog?.mood !== undefined
          const symptomCount = dayLog?.symptoms.length ?? 0
          const hasMoodOrSymptoms = hasMoodLogged || symptomCount > 0

          const isToday = dateString === todayDate
          const isSelected = dateString === selectedDate
          const isEstimatedOvulation =
            estimatedFertileWindow?.ovulationDate === dateString
          const isEstimatedFertile =
            estimatedFertileWindow !== null &&
            compareDateStrings(dateString, estimatedFertileWindow.startDate) >=
              0 &&
            compareDateStrings(dateString, estimatedFertileWindow.endDate) <= 0

          const isFutureDay = compareDateStrings(dateString, todayDate) > 0
          const isTickedInDraft = isSelecting && draftDateSet.has(dateString)
          const hasPrevTicked =
            isTickedInDraft && draftDateSet.has(addDays(dateString, -1))
          const hasNextTicked =
            isTickedInDraft && draftDateSet.has(addDays(dateString, 1))
          const isDraftFirst = isTickedInDraft && !hasPrevTicked
          const isDraftLast = isTickedInDraft && !hasNextTicked
          const isBlockedInSelection = isSelecting && isFutureDay

          let cellClasses =
            'bg-surface-muted/45 text-ink hover:bg-surface-muted'

          if (isSelecting) {
            if (isTickedInDraft) {
              if (isDraftFirst || isDraftLast) {
                cellClasses =
                  'bg-burgundy-700 text-surface font-semibold ring-2 ring-burgundy-700 ring-offset-2 ring-offset-surface hover:bg-burgundy-800'
              } else {
                cellClasses =
                  'bg-dusty-100 text-burgundy-700 font-semibold border border-dusty-300 hover:bg-dusty-200/70'
              }
            } else if (isBlockedInSelection) {
              cellClasses =
                'bg-surface-muted/35 text-ink-muted/60 opacity-50 cursor-not-allowed'
            } else if (status === 'estimated') {
              cellClasses =
                'border border-dashed border-lavender-300 bg-lavender-50/70 text-plum-700 hover:bg-dusty-50'
            } else {
              cellClasses =
                'bg-surface border border-border-soft text-ink hover:border-dusty-300 hover:bg-dusty-50'
            }

            if (isToday && !isTickedInDraft) {
              cellClasses += ' ring-2 ring-sage-700'
            }
          } else {
            if (status === 'period') {
              cellClasses =
                'bg-blush-100/85 text-blush-700 font-semibold hover:bg-blush-200/75'
              if (periodRole === 'single') {
                cellClasses += ' border-x-[3px] border-x-blush-600'
              } else if (periodRole === 'start') {
                cellClasses += ' border-l-[3px] border-l-blush-600'
              } else if (periodRole === 'end') {
                cellClasses += ' border-r-[3px] border-r-blush-600'
              }
            } else if (status === 'estimated') {
              cellClasses =
                'border border-dashed border-lavender-300 bg-lavender-50 text-plum-700 font-medium hover:bg-lavender-100'
            }

            if (isSelected) {
              cellClasses +=
                ' ring-2 ring-burgundy-700 ring-offset-2 ring-offset-surface'
            } else if (isToday) {
              cellClasses += ' ring-2 ring-sage-700 bg-sage-50/80'
            }
          }

          const ariaParts: string[] = [
            FULL_DAY_ARIA_FORMATTER.format(
              new Date(parseDateToUtcMs(dateString)),
            ),
          ]
          if (isToday) ariaParts.push('today')
          if (isSelecting) {
            if (isTickedInDraft) {
              if (isDraftFirst && isDraftLast) {
                ariaParts.push('ticked period day, tap to remove')
              } else if (isDraftFirst) {
                ariaParts.push('ticked period start date, tap to remove')
              } else if (isDraftLast) {
                ariaParts.push('ticked period end date, tap to remove')
              } else {
                ariaParts.push('ticked period date, tap to remove')
              }
            } else if (isFutureDay) {
              ariaParts.push('future date, cannot select for period')
            } else {
              ariaParts.push('tap to add tick for period')
            }
          } else {
            if (status === 'period' && periodRole) {
              ariaParts.push(PERIOD_ROLE_ARIA[periodRole])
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
            if (hasMoodLogged) {
              ariaParts.push('mood logged')
            }
            if (symptomCount > 0) {
              ariaParts.push(
                `${symptomCount} ${symptomCount === 1 ? 'symptom' : 'symptoms'} logged`,
              )
            }
            if (isEstimatedOvulation) {
              ariaParts.push('estimated ovulation day, not confirmed')
            } else if (isEstimatedFertile) {
              ariaParts.push('estimated fertile window, not confirmed')
            }
          }

          const titleParts: string[] = []
          if (!isSelecting) {
            if (dailyFlow !== null) titleParts.push(FLOW_ARIA_LABELS[dailyFlow])
            if (hasMoodLogged) titleParts.push('Mood logged')
            if (symptomCount > 0) {
              titleParts.push(
                `${symptomCount} ${symptomCount === 1 ? 'symptom' : 'symptoms'}`,
              )
            }
          }

          return (
            <button
              key={dateString}
              ref={(element) => {
                if (element) {
                  dayButtonRefs.current.set(dateString, element)
                } else {
                  dayButtonRefs.current.delete(dateString)
                }
              }}
              type="button"
              tabIndex={dateString === activeTabStopDate ? 0 : -1}
              onClick={() => {
                setRovingFocusDate(dateString)
                if (isSelecting) {
                  selectionMode.onToggleDate(dateString)
                } else {
                  onSelectDate(dateString)
                }
              }}
              onFocus={() => setRovingFocusDate(dateString)}
              onKeyDown={(event) => handleDayKeyDown(event, index)}
              aria-disabled={isBlockedInSelection || undefined}
              aria-current={isToday ? 'date' : undefined}
              aria-pressed={isSelecting ? isTickedInDraft : isSelected}
              aria-label={ariaParts.join(', ')}
              title={titleParts.length > 0 ? titleParts.join(' · ') : undefined}
              className={`relative flex aspect-square min-h-[40px] flex-col items-center justify-center rounded-xl text-xs tabular-nums transition sm:min-h-[44px] sm:rounded-2xl sm:text-sm ${cellClasses}`}
            >
              {/* Selection mode visible tick/checkmark on every selected date */}
              {isTickedInDraft && (
                <span
                  aria-hidden="true"
                  className={`absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full ${
                    isDraftFirst || isDraftLast
                      ? 'bg-surface text-burgundy-700'
                      : 'bg-burgundy-700 text-surface'
                  }`}
                >
                  <CheckIcon className="h-2.5 w-2.5" />
                </span>
              )}

              {/* Top-left diamond marker for logged mood/symptoms */}
              {!isSelecting && hasMoodOrSymptoms && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 left-1.5 h-1.5 w-1.5 rotate-45 rounded-[1px] bg-plum-600"
                />
              )}

              {/* Top-right marker for estimated fertile / ovulation day */}
              {!isSelecting && isEstimatedFertile && (
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ${
                    isEstimatedOvulation
                      ? 'bg-burgundy-700 ring-2 ring-dusty-200'
                      : 'bg-sage-400'
                  }`}
                />
              )}

              <span
                className={
                  isTickedInDraft
                    ? 'translate-y-0.5'
                    : dailyFlow !== null
                      ? '-translate-y-0.5'
                      : ''
                }
              >
                {dayNumber}
              </span>

              {isTickedInDraft && (isDraftFirst || isDraftLast) && (
                <span
                  aria-hidden="true"
                  className="hidden text-[9px] leading-none font-semibold tracking-wide uppercase sm:inline"
                >
                  {isDraftFirst && isDraftLast
                    ? 'Start'
                    : isDraftFirst
                      ? 'Start'
                      : 'End'}
                </span>
              )}

              {!isSelecting && dailyFlow !== null && (
                <span className="absolute bottom-1.5 flex items-center justify-center">
                  <FlowIndicator flow={dailyFlow} />
                </span>
              )}
              {!isSelecting && isToday && dailyFlow === null && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 h-1.5 w-1.5 rounded-full bg-sage-700"
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Period selection mode Cancel / Save / Change Summary bar directly below calendar */}
      {isSelecting && !pendingDiff && (
        <div
          role="region"
          aria-label="Period date selection actions"
          className="mt-5 space-y-3 rounded-2xl border border-dusty-200 bg-dusty-50/75 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
            <span>
              {sortedDraftDates.length === 0 ? (
                'Koi date ticked nahi hai — Save karne par existing periods remove karne ki confirmation milegi.'
              ) : (
                <>
                  <strong className="font-semibold text-burgundy-700 tabular-nums">
                    {sortedDraftDates.length}{' '}
                    {sortedDraftDates.length === 1 ? 'date' : 'dates'} ticked
                  </strong>{' '}
                  · Existing saved dates pre-ticked hain; tap karke add ya
                  remove karo.
                </>
              )}
            </span>

            <span className="font-medium text-ink-muted">
              Press Esc to cancel
            </span>
          </div>

          {selectionMode.error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-blush-300 bg-surface px-3 py-2 text-xs font-medium text-blush-700"
            >
              <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{selectionMode.error}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={selectionMode.onCancel}
              className="min-h-[42px] rounded-full border border-border-strong bg-surface px-5 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={selectionMode.onRequestSave}
              className="min-h-[42px] rounded-full bg-burgundy-700 px-6 py-2 text-xs font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 active:scale-[0.99]"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* Explicit change-summary confirmation before modifying or removing existing periods */}
      {isSelecting && pendingDiff && (
        <div
          role="alertdialog"
          aria-labelledby="period-changes-confirm-title"
          className="mt-5 space-y-3 rounded-2xl border border-dusty-300 bg-dusty-50 p-4"
        >
          <div>
            <h3
              id="period-changes-confirm-title"
              className="font-serif text-base font-medium text-burgundy-700"
            >
              Confirm period changes
            </h3>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Save karne se pehle ye exact changes review kar lo. Daily flow,
              mood aur symptoms apne original dates par safe rahenge.
            </p>
          </div>

          <ul className="space-y-1.5 text-xs">
            {pendingDiff.added.map((record) => (
              <li
                key={`add-${record.startDate}`}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-sage-200 bg-sage-50 px-3 py-2 text-sage-800"
              >
                <Badge variant="lavender">Added</Badge>
                <span className="font-mono font-medium">
                  {formatPeriodRange(record)}
                </span>
              </li>
            ))}
            {pendingDiff.modified.map(({ before, after }) => (
              <li
                key={`mod-${before.startDate}-${after.startDate}`}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-dusty-200 bg-surface px-3 py-2 text-ink"
              >
                <Badge variant="neutral">Updated</Badge>
                <span className="font-mono text-ink-muted line-through">
                  {formatPeriodRange(before)}
                </span>
                <span aria-hidden="true">→</span>
                <span className="font-mono font-semibold text-burgundy-700">
                  {formatPeriodRange(after)}
                </span>
              </li>
            ))}
            {pendingDiff.removed.map((record) => (
              <li
                key={`rem-${record.startDate}`}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-dusty-300 bg-dusty-100/75 px-3 py-2 text-burgundy-700"
              >
                <Badge variant="blush">Removed</Badge>
                <span className="font-mono font-semibold">
                  {formatPeriodRange(record)}
                </span>
                <span className="text-[11px]">(all dates unticked)</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              ref={keepEditingRef}
              type="button"
              onClick={selectionMode.onDismissConfirm}
              className="min-h-[42px] rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
            >
              Keep editing
            </button>
            <button
              type="button"
              onClick={selectionMode.onCancel}
              className="min-h-[42px] rounded-full border border-border-soft bg-surface px-4 py-2 text-xs font-medium text-ink-muted transition hover:bg-surface-muted hover:text-ink"
            >
              Cancel all
            </button>
            <button
              type="button"
              onClick={selectionMode.onConfirmSave}
              className="min-h-[42px] rounded-full bg-burgundy-700 px-5 py-2 text-xs font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
            >
              Confirm &amp; Save
            </button>
          </div>
        </div>
      )}

      {/* Legend with distinct shapes and positions (never colour alone) */}
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-soft pt-4 text-xs text-ink-secondary">
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border-l-[3px] border-l-blush-600 bg-blush-100" />
          <span>Start</span>
          <span className="h-3 w-3 rounded-sm bg-blush-100" />
          <span>Period</span>
          <span className="h-3 w-3 rounded-sm border-r-[3px] border-r-blush-600 bg-blush-100" />
          <span>End</span>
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
          <span className="h-3 w-3 rounded-full border-2 border-sage-700 bg-sage-50" />
          <span>Today ({todayShortLabel})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rotate-45 rounded-[1px] bg-plum-600" />
          <span>Mood / symptoms</span>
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
            <span className="h-2 w-2 rounded-full bg-sage-400" />
            <span>Est. fertile window</span>
            <span className="h-2 w-2 rounded-full bg-burgundy-700 ring-2 ring-dusty-200" />
            <span>Est. ovulation (not confirmed)</span>
          </div>
        )}
      </div>
    </Card>
  )
}
