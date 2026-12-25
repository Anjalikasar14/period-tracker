import {
  addDays,
  calculatePeriodDuration,
  compareDateStrings,
  findCloseStartGroups,
  isValidDateString,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { useMemo, useRef, useState } from 'react'
import { useInlineConfirmFocus } from '../../hooks/useDialogFocus'
import type {
  CloseStartGroup,
  CycleSummary,
  DailyLogEntry,
  DateString,
  FlowLevel,
  PeriodLogEntry,
} from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { DaisySprig, LeafSprig, WavyRule } from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { InfoIcon, PlusIcon } from '../ui/Icons'

type CycleHistoryViewProps = {
  records: PeriodLogEntry[]
  logsByDate: Record<DateString, DailyLogEntry>
  cycleSummary: CycleSummary
  onOpenLogPeriod: () => void
  onEditRecord: (record: PeriodLogEntry) => void
  onDeleteRecord: (startDate: DateString) => boolean
  onMergeCloseGroup: (group: CloseStartGroup) => boolean
}

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

const FLOW_LABELS: Record<FlowLevel, string> = {
  none: 'No bleeding',
  spotting: 'Spotting',
  light: 'Light',
  medium: 'Medium',
  heavy: 'Heavy',
}

const FLOW_SUMMARY_ORDER: FlowLevel[] = [
  'heavy',
  'medium',
  'light',
  'spotting',
  'none',
]

function formatEpisodeRange(record: PeriodLogEntry): string {
  const startLabel = FULL_DATE_FORMATTER.format(
    new Date(parseDateToUtcMs(record.startDate)),
  )
  if (!record.endDate) {
    return startLabel
  }

  const endLabel = FULL_DATE_FORMATTER.format(
    new Date(parseDateToUtcMs(record.endDate)),
  )
  return record.startDate === record.endDate
    ? startLabel
    : `${SHORT_DATE_FORMATTER.format(new Date(parseDateToUtcMs(record.startDate)))} – ${endLabel}`
}

function getGroupKey(group: CloseStartGroup): string {
  return group.startDates.join('|')
}

/**
 * Counts ONLY explicitly logged daily flow entries within the period range.
 * Missing/unlogged days are NEVER counted as "No bleeding".
 */
function summarizeLoggedDailyFlow(
  record: PeriodLogEntry,
  logsByDate: Record<DateString, DailyLogEntry>,
): { loggedDaysCount: number; parts: string[] } {
  if (!isValidDateString(record.startDate)) {
    return { loggedDaysCount: 0, parts: [] }
  }

  const effectiveEnd =
    record.endDate &&
    isValidDateString(record.endDate) &&
    compareDateStrings(record.endDate, record.startDate) >= 0
      ? record.endDate
      : record.startDate

  const counts = new Map<FlowLevel, number>()
  let loggedDaysCount = 0
  let cursor = record.startDate
  let guard = 0

  while (compareDateStrings(cursor, effectiveEnd) <= 0 && guard < 366) {
    const flow = logsByDate[cursor]?.flow ?? null
    if (flow !== null) {
      counts.set(flow, (counts.get(flow) ?? 0) + 1)
      loggedDaysCount += 1
    }
    cursor = addDays(cursor, 1)
    guard += 1
  }

  const parts = FLOW_SUMMARY_ORDER.filter((flow) => (counts.get(flow) ?? 0) > 0).map(
    (flow) => `${FLOW_LABELS[flow]} (${counts.get(flow)}d)`,
  )

  return { loggedDaysCount, parts }
}

export function CycleHistoryView({
  records,
  logsByDate,
  cycleSummary,
  onOpenLogPeriod,
  onEditRecord,
  onDeleteRecord,
  onMergeCloseGroup,
}: CycleHistoryViewProps) {
  const [confirmingDeleteDate, setConfirmingDeleteDate] =
    useState<DateString | null>(null)
  const [dismissedGroupKeys, setDismissedGroupKeys] = useState<string[]>([])
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null)

  useInlineConfirmFocus({
    isOpen: confirmingDeleteDate !== null,
    focusRef: cancelDeleteRef,
    onCancel: () => setConfirmingDeleteDate(null),
  })

  const sortedRecords = useMemo(
    () =>
      [...records].sort((a, b) =>
        compareDateStrings(b.startDate, a.startDate),
      ),
    [records],
  )

  const intervalByStartDate = useMemo(
    () =>
      new Map(
        cycleSummary.cycles.map((interval) => [interval.startDate, interval]),
      ),
    [cycleSummary.cycles],
  )

  const closeGroups = useMemo(
    () =>
      findCloseStartGroups(cycleSummary.validPeriods).filter(
        (group) => !dismissedGroupKeys.includes(getGroupKey(group)),
      ),
    [cycleSummary.validPeriods, dismissedGroupKeys],
  )

  function handleConfirmDelete(startDate: DateString) {
    onDeleteRecord(startDate)
    setConfirmingDeleteDate(null)
  }

  if (sortedRecords.length === 0) {
    return (
      <Card className="bg-gradient-to-br from-surface via-dusty-50/65 to-sage-50/45 p-8 text-center sm:p-12">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-dashed border-sage-300 bg-surface/80">
          <DaisySprig className="h-14 w-14" />
        </div>
        <h2 className="mt-4 font-serif text-2xl font-medium tracking-tight text-burgundy-700">
          Abhi koi period logged nahi hai
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
          Your cycle, your pace. Pehla period log karte hi yaha tumhari timeline
          aur cycle lengths dikhengi.
        </p>
        <button
          type="button"
          onClick={onOpenLogPeriod}
          className="mt-6 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-burgundy-700 px-6 py-3 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
        >
          <PlusIcon className="h-4 w-4" />
          <span>Log Period</span>
        </button>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Compact real-data summary (actual history only, separate from preferences) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-dusty-200/80 bg-dusty-50/75 p-5">
          <p className="text-[11px] font-medium tracking-wider text-burgundy-700 uppercase">
            Periods Logged
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-burgundy-700">
            {sortedRecords.length}
          </p>
        </Card>

        <Card className="border-sage-200/80 bg-sage-50/75 p-5">
          <p className="text-[11px] font-medium tracking-wider text-sage-800 uppercase">
            Completed Cycles
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-burgundy-700">
            {cycleSummary.cycles.length}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
            Avg Historical Cycle
          </p>
          <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-burgundy-700">
            {cycleSummary.averageCycleLength !== null
              ? `${cycleSummary.averageCycleLength}d`
              : '—'}
          </p>
        </Card>
      </div>

      {/* Explicit overlap warning if legacy data contains overlapping ranges */}
      {cycleSummary.issues.overlappingPeriods.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-blush-300 bg-blush-50 px-4 py-3.5 text-xs leading-relaxed text-blush-700"
        >
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-blush-700" />
          <p>
            Kuch periods ki dates overlap kar rahi hain — unhe cycle length
            calculation se alag rakha gaya hai jab tak tum review ya edit na
            karo.
          </p>
        </div>
      )}

      {/* Non-destructive review suggestions for closely spaced start dates */}
      {closeGroups.map((group) => {
        const key = getGroupKey(group)
        return (
          <div
            key={key}
            className="rounded-[24px] border border-sage-300 bg-sage-50 p-4 sm:p-5"
          >
            <div className="flex items-start gap-3">
              <InfoIcon className="mt-0.5 h-5 w-5 shrink-0 text-sage-700" />
              <div className="flex-1 space-y-2">
                <p className="text-sm font-semibold text-burgundy-700">
                  Ek baar check kar lo — ye dates kaafi close hain
                </p>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  Logged start dates:{' '}
                  <strong className="font-mono font-semibold text-ink">
                    {group.startDates.join(', ')}
                  </strong>
                  . Ye sirf ek review suggestion hai (medical rule ya automatic
                  change nahi). Agar ye ek hi period hai, toh inhe combine kar
                  sakti ho:{' '}
                  <strong className="font-semibold text-ink">
                    {group.suggestedStartDate} – {group.suggestedEndDate}
                  </strong>
                  .
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onMergeCloseGroup(group)}
                    className="min-h-[40px] rounded-xl bg-plum-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-plum-700"
                  >
                    Combine these period entries ({group.suggestedStartDate} –{' '}
                    {group.suggestedEndDate})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedGroupKeys((prev) => [...prev, key])
                    }
                    className="min-h-[40px] rounded-xl border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
                  >
                    Keep separate
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      })}

      {/* Reverse-chronological logged period list */}
      <Card className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <LeafSprig className="mt-0.5 h-8 w-8 shrink-0" />
            <div>
              <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
                Logged Periods
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Newest first · Cycle length sirf alag-alag period start dates ke
                beech count hoti hai
              </p>
            </div>
          </div>
          <Badge variant="neutral">Browser local</Badge>
        </div>

        <WavyRule className="mt-4 h-3 w-full opacity-80" />

        <ul className="mt-4 space-y-3" aria-label="Logged periods">
          {sortedRecords.map((record) => {
            const interval = intervalByStartDate.get(record.startDate)
            const durationDays = calculatePeriodDuration(record)
            const isLatest =
              cycleSummary.latestPeriodStartDate === record.startDate
            const isConfirmingDelete = confirmingDeleteDate === record.startDate
            const dailyFlowSummary = summarizeLoggedDailyFlow(
              record,
              logsByDate,
            )

            return (
              <li
                key={record.startDate}
                className="rounded-2xl border border-border-soft bg-canvas/80 p-4 transition hover:border-border-strong sm:p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-serif text-base font-medium text-burgundy-700">
                        {formatEpisodeRange(record)}
                      </p>
                      {!record.endDate && (
                        <Badge variant="blush">Ongoing</Badge>
                      )}
                      {record.legacyOverallFlow && (
                        <Badge variant="neutral">
                          Legacy overall:{' '}
                          {FLOW_LABELS[record.legacyOverallFlow]}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
                      <span className="font-mono text-ink-muted">
                        {record.startDate}
                        {record.endDate ? ` → ${record.endDate}` : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      {durationDays !== null ? (
                        <span>
                          Duration:{' '}
                          <strong className="font-semibold text-ink">
                            {durationDays} {durationDays === 1 ? 'day' : 'days'}
                          </strong>
                        </span>
                      ) : (
                        <span>End date not set</span>
                      )}
                      <span aria-hidden="true">·</span>
                      {interval ? (
                        <span>
                          Cycle length:{' '}
                          <strong className="font-semibold text-ink">
                            {interval.lengthDays} days
                          </strong>{' '}
                          (until{' '}
                          {SHORT_DATE_FORMATTER.format(
                            new Date(parseDateToUtcMs(interval.nextStartDate)),
                          )}
                          )
                        </span>
                      ) : isLatest && cycleSummary.currentCycleDay !== null ? (
                        <span>
                          Current cycle ·{' '}
                          <strong className="font-semibold text-ink">
                            Day {cycleSummary.currentCycleDay}
                          </strong>
                        </span>
                      ) : (
                        <span>No next period logged yet</span>
                      )}
                    </div>

                    <p className="text-xs text-ink-muted">
                      {dailyFlowSummary.loggedDaysCount > 0 ? (
                        <>
                          Daily flow logged:{' '}
                          <span className="font-medium text-ink-secondary">
                            {dailyFlowSummary.parts.join(', ')}
                          </span>
                        </>
                      ) : (
                        <span>
                          No daily flow logged yet — add it in Daily Check-in.
                        </span>
                      )}
                    </p>
                  </div>

                  {!isConfirmingDelete && (
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                      {!record.endDate && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmingDeleteDate(null)
                            onEditRecord(record)
                          }}
                          className="min-h-[38px] rounded-xl border border-lavender-300 bg-lavender-50 px-3.5 py-2 text-xs font-medium text-plum-700 transition hover:bg-lavender-100"
                        >
                          Add End Date
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingDeleteDate(null)
                          onEditRecord(record)
                        }}
                        className="min-h-[38px] rounded-xl border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary transition hover:border-lavender-300 hover:bg-lavender-50 hover:text-plum-700"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingDeleteDate(record.startDate)}
                        className="min-h-[38px] rounded-xl border border-blush-200 bg-blush-50 px-3.5 py-2 text-xs font-medium text-blush-700 transition hover:bg-blush-100"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>

                {isConfirmingDelete && (
                  <div
                    role="alertdialog"
                    aria-label={`Confirm deletion of period starting ${record.startDate}`}
                    className="mt-4 flex flex-col gap-3 rounded-2xl border border-blush-300 bg-blush-50/80 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      Pakka period{' '}
                      <strong className="font-semibold text-ink">
                        {record.startDate}
                        {record.endDate ? ` – ${record.endDate}` : ''}
                      </strong>{' '}
                      delete karna hai? Summary aur calendar apne aap update ho
                      jayenge.
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        ref={cancelDeleteRef}
                        type="button"
                        onClick={() => setConfirmingDeleteDate(null)}
                        className="min-h-[38px] rounded-xl border border-border-strong bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmDelete(record.startDate)}
                        className="min-h-[38px] rounded-xl bg-blush-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blush-700"
                      >
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
