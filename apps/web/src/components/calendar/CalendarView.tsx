import {
  calculatePeriodDuration,
  compareDateStrings,
  isValidDateString,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { useRef, useState } from 'react'
import { MOOD_OPTIONS, SYMPTOM_OPTIONS } from '../../data/mockData'
import { useInlineConfirmFocus } from '../../hooks/useDialogFocus'
import type {
  CalendarMonth,
  DailyLogEntry,
  DateString,
  EstimatedFertileWindow,
  EstimatedWindow,
  FlowLevel,
  PeriodDayRole,
  PeriodLogEntry,
} from '../../types/tracker'
import { PeriodCalendar } from '../dashboard/PeriodCalendar'
import { SymptomLogger } from '../dashboard/SymptomLogger'
import { Badge } from '../ui/Badge'
import { DaisySprig } from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { PlusIcon } from '../ui/Icons'

type CalendarSelectionMode = {
  mode: 'create' | 'edit'
  draftDates: readonly DateString[]
  blockedDates: ReadonlySet<DateString>
  error: string | null
  onToggleDate: (date: DateString) => void
  onCancel: () => void
  onSave: () => void
}

type CalendarViewProps = {
  visibleMonth: CalendarMonth
  todayDate: DateString
  selectedDate: DateString
  periodRecords: PeriodLogEntry[]
  periodDates: ReadonlySet<DateString>
  periodDayRoles: ReadonlyMap<DateString, PeriodDayRole>
  logsByDate: Record<DateString, DailyLogEntry>
  currentDailyLog: DailyLogEntry
  estimatedWindow: EstimatedWindow | null
  estimatedFertileWindow: EstimatedFertileWindow | null
  loggerResetKey: number
  onSelectDate: (date: DateString) => void
  onPrevMonth: () => void
  onNextMonth: () => void
  onGoToToday: () => void
  onUpdateDailyLog: (
    date: DateString,
    updater: (prev: DailyLogEntry) => DailyLogEntry,
  ) => boolean
  onConfirmDailyLogSave: (date: DateString) => boolean
  onStartLogPeriod: () => void
  onEditPeriod: (record: PeriodLogEntry) => void
  onDeletePeriod: (startDate: DateString) => boolean
  selectionMode?: CalendarSelectionMode | null
}

const FULL_SELECTED_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

const FLOW_LABELS: Record<FlowLevel, string> = {
  none: 'No bleeding',
  spotting: 'Spotting',
  light: 'Light',
  medium: 'Medium',
  heavy: 'Heavy',
}

const MOOD_LABEL_MAP = new Map(MOOD_OPTIONS.map((m) => [m.value, m.label]))
const SYMPTOM_LABEL_MAP = new Map(SYMPTOM_OPTIONS.map((s) => [s.id, s.label]))

function getPeriodsCoveringDate(
  records: readonly PeriodLogEntry[],
  targetDate: DateString,
): PeriodLogEntry[] {
  return records
    .filter((record) => {
      if (!isValidDateString(record.startDate)) return false
      const effectiveEnd =
        record.endDate &&
        isValidDateString(record.endDate) &&
        compareDateStrings(record.endDate, record.startDate) >= 0
          ? record.endDate
          : record.startDate

      return (
        compareDateStrings(targetDate, record.startDate) >= 0 &&
        compareDateStrings(targetDate, effectiveEnd) <= 0
      )
    })
    .sort((a, b) => compareDateStrings(a.startDate, b.startDate))
}

export function CalendarView({
  visibleMonth,
  todayDate,
  selectedDate,
  periodRecords,
  periodDates,
  periodDayRoles,
  logsByDate,
  currentDailyLog,
  estimatedWindow,
  estimatedFertileWindow,
  loggerResetKey,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onGoToToday,
  onUpdateDailyLog,
  onConfirmDailyLogSave,
  onStartLogPeriod,
  onEditPeriod,
  onDeletePeriod,
  selectionMode = null,
}: CalendarViewProps) {
  const [confirmingDeleteStart, setConfirmingDeleteStart] =
    useState<DateString | null>(null)
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null)

  useInlineConfirmFocus({
    isOpen: confirmingDeleteStart !== null,
    focusRef: cancelDeleteRef,
    onCancel: () => setConfirmingDeleteStart(null),
  })

  const selectedDateLabel = FULL_SELECTED_DATE_FORMATTER.format(
    new Date(parseDateToUtcMs(selectedDate)),
  )
  const isToday = selectedDate === todayDate
  const isFutureDate = compareDateStrings(selectedDate, todayDate) > 0
  const matchingPeriods = getPeriodsCoveringDate(periodRecords, selectedDate)
  const hasAnyData =
    periodRecords.length > 0 || Object.keys(logsByDate).length > 0

  const isInEstimatedWindow =
    estimatedWindow !== null &&
    compareDateStrings(selectedDate, estimatedWindow.startDate) >= 0 &&
    compareDateStrings(selectedDate, estimatedWindow.endDate) <= 0

  const isEstimatedOvulation =
    estimatedFertileWindow?.ovulationDate === selectedDate
  const isInEstimatedFertile =
    estimatedFertileWindow !== null &&
    compareDateStrings(selectedDate, estimatedFertileWindow.startDate) >= 0 &&
    compareDateStrings(selectedDate, estimatedFertileWindow.endDate) <= 0

  const hasAnyCheckIn =
    currentDailyLog.flow !== null ||
    currentDailyLog.mood !== null ||
    currentDailyLog.symptoms.length > 0

  function handleConfirmDelete(startDate: DateString) {
    onDeletePeriod(startDate)
    setConfirmingDeleteStart(null)
  }

  return (
    <div className="space-y-5">
      {/* Subtle, welcoming hint when user hasn't logged much yet — keeps calendar front and center */}
      {!hasAnyData && (
        <div className="flex items-center gap-2.5 rounded-[24px] border border-sage-200 bg-sage-50/80 px-4 py-3.5">
          <DaisySprig className="h-10 w-10 shrink-0" />
          <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
            <strong className="font-semibold text-burgundy-700">
              Your calendar is ready whenever you are ♡
            </strong>{' '}
            Koi bhi date select karke daily check-in add karo — ya calendar ke{' '}
            <strong className="font-semibold text-ink">Log Period</strong>{' '}
            button se apna pehla period start confirm karo.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Full calendar */}
        <div className="xl:col-span-7">
          <PeriodCalendar
            visibleMonth={visibleMonth}
            todayDate={todayDate}
            selectedDate={selectedDate}
            periodDates={periodDates}
            periodDayRoles={periodDayRoles}
            logsByDate={logsByDate}
            estimatedWindow={estimatedWindow}
            estimatedFertileWindow={estimatedFertileWindow}
            onSelectDate={(date) => {
              setConfirmingDeleteStart(null)
              onSelectDate(date)
            }}
            onPrevMonth={onPrevMonth}
            onNextMonth={onNextMonth}
            onGoToToday={() => {
              setConfirmingDeleteStart(null)
              onGoToToday()
            }}
            onStartLogPeriod={() => {
              setConfirmingDeleteStart(null)
              onStartLogPeriod()
            }}
            selectionMode={selectionMode}
          />
        </div>

        {/* Right (desktop) / Below (mobile): Selected Date Details + Daily Check-in */}
        <div className="space-y-5 xl:col-span-5">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                  Selected Date
                </p>
                <h2 className="mt-1 font-serif text-xl font-medium tracking-tight text-burgundy-700">
                  {selectedDateLabel}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {isToday && <Badge variant="lavender">Today</Badge>}
                {isFutureDate && <Badge variant="neutral">Future date</Badge>}
              </div>
            </div>

            {/* Period membership + Edit / Delete controls */}
            {matchingPeriods.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {matchingPeriods.map((period) => {
                  const durationDays = calculatePeriodDuration(period)
                  const isConfirming = confirmingDeleteStart === period.startDate

                  return (
                    <div
                      key={period.startDate}
                      className="rounded-2xl border border-blush-200 bg-blush-50/70 p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="blush">Logged Period</Badge>
                            {!period.endDate && (
                              <Badge variant="neutral">Ongoing</Badge>
                            )}
                          </div>
                          <p className="text-xs font-medium text-ink">
                            <span className="font-mono">{period.startDate}</span>
                            {period.endDate ? (
                              <>
                                {' '}
                                →{' '}
                                <span className="font-mono">
                                  {period.endDate}
                                </span>
                                {durationDays !== null && (
                                  <span className="text-ink-secondary">
                                    {' '}
                                    ({durationDays}{' '}
                                    {durationDays === 1 ? 'day' : 'days'})
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-ink-secondary">
                                {' '}
                                · End date not set yet
                              </span>
                            )}
                          </p>
                        </div>

                        {!isConfirming && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditPeriod(period)}
                              aria-label={`Edit period starting ${period.startDate}`}
                              className="min-h-[38px] rounded-full border border-border-strong bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition hover:border-sage-300 hover:bg-sage-50 hover:text-sage-800"
                            >
                              Edit Period
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmingDeleteStart(period.startDate)
                              }
                              aria-label={`Delete period starting ${period.startDate}`}
                              className="min-h-[38px] rounded-full border border-dusty-200 bg-surface px-3.5 py-1.5 text-xs font-medium text-burgundy-700 transition hover:bg-dusty-100"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>

                      {isConfirming && (
                        <div
                          role="alertdialog"
                          aria-label={`Confirm deletion of period starting ${period.startDate}`}
                          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blush-300 bg-surface p-3"
                        >
                          <p className="text-xs text-ink-secondary">
                            Delete period starting{' '}
                            <strong className="font-semibold text-ink">
                              {period.startDate}
                            </strong>
                            ?
                          </p>
                          <div className="flex items-center gap-1.5">
                            <button
                              ref={cancelDeleteRef}
                              type="button"
                              onClick={() => setConfirmingDeleteStart(null)}
                              className="min-h-[38px] rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-muted"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleConfirmDelete(period.startDate)
                              }
                              className="min-h-[38px] rounded-lg bg-blush-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blush-700"
                            >
                              Confirm Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-soft bg-canvas p-3.5">
                <p className="text-xs text-ink-secondary">
                  {isFutureDate
                    ? 'Future date — period start sirf today ya pehle ki dates ke liye log hota hai.'
                    : 'Is date par koi period range logged nahi hai.'}
                </p>
                {!isFutureDate && !selectionMode && (
                  <button
                    type="button"
                    onClick={onStartLogPeriod}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-burgundy-700 px-4 py-1.5 text-xs font-semibold text-surface transition hover:bg-burgundy-800"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                    <span>Log Period</span>
                  </button>
                )}
              </div>
            )}

            {/* Estimate context (clearly labelled as estimated, never confirmed) */}
            {(isInEstimatedWindow || isInEstimatedFertile) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {isInEstimatedWindow && (
                  <Badge variant="lavender">
                    {estimatedWindow?.fallbackSource === 'preference'
                      ? 'Preference-based starting window'
                      : estimatedWindow?.fallbackSource === 'default'
                        ? 'Default estimate window'
                        : 'Estimated period window'}
                  </Badge>
                )}
                {isEstimatedOvulation ? (
                  <Badge variant="blush">
                    Est. ovulation (not confirmed)
                  </Badge>
                ) : isInEstimatedFertile ? (
                  <Badge variant="lavender">
                    Est. fertile window (not confirmed)
                  </Badge>
                ) : null}
              </div>
            )}

            {/* Concise summary of currently saved daily check-in */}
            <div className="mt-4 border-t border-border-soft pt-3.5 text-xs text-ink-secondary">
              {hasAnyCheckIn ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  <span>
                    Flow:{' '}
                    <strong className="font-semibold text-ink">
                      {currentDailyLog.flow !== null
                        ? FLOW_LABELS[currentDailyLog.flow]
                        : 'Not logged'}
                    </strong>
                  </span>
                  <span>
                    Mood:{' '}
                    <strong className="font-semibold text-ink">
                      {currentDailyLog.mood
                        ? (MOOD_LABEL_MAP.get(currentDailyLog.mood) ??
                          currentDailyLog.mood)
                        : 'Not logged'}
                    </strong>
                  </span>
                  <span>
                    Symptoms:{' '}
                    <strong className="font-semibold text-ink">
                      {currentDailyLog.symptoms.length > 0
                        ? currentDailyLog.symptoms
                            .map((id) => SYMPTOM_LABEL_MAP.get(id) ?? id)
                            .join(', ')
                        : 'None logged'}
                    </strong>
                  </span>
                </div>
              ) : (
                <p className="text-ink-muted">
                  Abhi is date ka koi daily check-in nahi hai — neeche flow,
                  mood ya symptoms add kar sakti ho.
                </p>
              )}
            </div>
          </Card>

          <SymptomLogger
            key={loggerResetKey}
            selectedDate={selectedDate}
            currentLog={currentDailyLog}
            onUpdateLog={onUpdateDailyLog}
            onConfirmSave={onConfirmDailyLogSave}
          />
        </div>
      </div>
    </div>
  )
}
