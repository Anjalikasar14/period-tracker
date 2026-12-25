import {
  CLOSE_START_REVIEW_GAP_DAYS,
  calculatePeriodDuration,
  compareDateStrings,
  diffInDays,
  episodesOverlap,
  isValidDateString,
} from '@period-tracker/shared'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { PERIOD_FLOW_OPTIONS } from '../../data/mockData'
import type {
  DateString,
  PeriodFlowLevel,
  PeriodLogEntry,
} from '../../types/tracker'
import { CheckIcon, CloseIcon, DropletIcon, InfoIcon } from '../ui/Icons'

type LogPeriodModalProps = {
  defaultDate: DateString
  todayDate: DateString
  existingRecords: PeriodLogEntry[]
  editingRecord?: PeriodLogEntry | null
  onClose: () => void
  onSave: (entry: PeriodLogEntry, originalStartDate?: DateString) => boolean
  onExtendEpisode: (targetStartDate: DateString, newEndDate: DateString) => boolean
}

type SaveOutcome = 'none' | 'persisted' | 'memory-only'

type CloseDateCandidate = {
  target: PeriodLogEntry
  newEndDate: DateString
  gapDays: number
}

export function LogPeriodModal({
  defaultDate,
  todayDate,
  existingRecords,
  editingRecord = null,
  onClose,
  onSave,
  onExtendEpisode,
}: LogPeriodModalProps) {
  const isEditing = editingRecord !== null
  const clampedDefaultDate =
    compareDateStrings(defaultDate, todayDate) > 0 ? todayDate : defaultDate
  const initialStartDate = editingRecord?.startDate ?? clampedDefaultDate
  const initialEndDate = editingRecord?.endDate ?? ''
  const initialFlow = editingRecord?.flow ?? 'medium'

  // Local modal state kept completely separate from SymptomLogger.
  const [startDate, setStartDate] = useState<DateString>(initialStartDate)
  const [endDate, setEndDate] = useState<string>(initialEndDate)
  const [flow, setFlow] = useState<PeriodFlowLevel>(initialFlow)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [closeCandidate, setCloseCandidate] =
    useState<CloseDateCandidate | null>(null)
  const [saveOutcome, setSaveOutcome] = useState<SaveOutcome>('none')
  const [savedSummary, setSavedSummary] = useState<{
    startDate: DateString
    endDate?: DateString
    flow: PeriodFlowLevel
    extended: boolean
  } | null>(null)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const liveDuration =
    isValidDateString(startDate) &&
    endDate.trim() !== '' &&
    isValidDateString(endDate)
      ? calculatePeriodDuration({ startDate, endDate })
      : null

  function clearFeedback() {
    setValidationError(null)
    setCloseCandidate(null)
  }

  function buildValidatedEntry(): PeriodLogEntry | null {
    if (!isValidDateString(startDate)) {
      setValidationError('Please enter a valid start date in YYYY-MM-DD format.')
      return null
    }

    if (compareDateStrings(startDate, todayDate) > 0) {
      setValidationError(
        `Future dates log nahi kar sakte. Please choose ${todayDate} or earlier.`,
      )
      return null
    }

    const trimmedEndDate = endDate.trim()
    let validatedEndDate: DateString | undefined

    if (trimmedEndDate !== '') {
      if (!isValidDateString(trimmedEndDate)) {
        setValidationError('Please enter a valid end date in YYYY-MM-DD format.')
        return null
      }

      if (compareDateStrings(trimmedEndDate, startDate) < 0) {
        setValidationError('End date start date se pehle nahi ho sakti.')
        return null
      }

      if (compareDateStrings(trimmedEndDate, todayDate) > 0) {
        setValidationError(
          `End date future mein nahi ho sakti (${todayDate} ya pehle choose karo).`,
        )
        return null
      }

      validatedEndDate = trimmedEndDate
    }

    const candidate: PeriodLogEntry = validatedEndDate
      ? { startDate, endDate: validatedEndDate, flow }
      : { startDate, flow }

    const otherRecords = isEditing
      ? existingRecords.filter(
          (record) => record.startDate !== editingRecord.startDate,
        )
      : existingRecords

    if (
      isEditing &&
      startDate !== editingRecord.startDate &&
      otherRecords.some((record) => record.startDate === startDate)
    ) {
      setValidationError(
        `${startDate} par ek episode pehle se logged hai. Koi aur date choose karo ya usse edit karo.`,
      )
      return null
    }

    const overlapping = otherRecords.find((record) =>
      episodesOverlap(candidate, record),
    )
    if (overlapping) {
      const range = overlapping.endDate
        ? `${overlapping.startDate} to ${overlapping.endDate}`
        : overlapping.startDate
      setValidationError(
        `Ye dates existing episode (${range}) ke saath overlap ho rahi hain. Us episode ki end date edit karo.`,
      )
      return null
    }

    return candidate
  }

  function commitEntry(entry: PeriodLogEntry) {
    const persisted = onSave(
      entry,
      isEditing ? editingRecord.startDate : undefined,
    )
    setSavedSummary({
      startDate: entry.startDate,
      endDate: entry.endDate,
      flow: entry.flow,
      extended: false,
    })
    setSaveOutcome(persisted ? 'persisted' : 'memory-only')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const candidate = buildValidatedEntry()
    if (!candidate) return

    // Non-destructive review suggestion (NOT a medical rule).
    if (!isEditing) {
      const nearbyEarlier = existingRecords
        .filter((record) => {
          const gap = diffInDays(record.startDate, candidate.startDate)
          return gap > 0 && gap <= CLOSE_START_REVIEW_GAP_DAYS
        })
        .sort((a, b) => compareDateStrings(b.startDate, a.startDate))[0]

      if (nearbyEarlier) {
        const newEndDate = candidate.endDate ?? candidate.startDate
        setCloseCandidate({
          target: nearbyEarlier,
          newEndDate,
          gapDays: diffInDays(nearbyEarlier.startDate, candidate.startDate),
        })
        return
      }
    }

    commitEntry(candidate)
  }

  function handleExtendExisting() {
    if (!closeCandidate) return

    const persisted = onExtendEpisode(
      closeCandidate.target.startDate,
      closeCandidate.newEndDate,
    )
    setSavedSummary({
      startDate: closeCandidate.target.startDate,
      endDate: closeCandidate.newEndDate,
      flow: closeCandidate.target.flow,
      extended: true,
    })
    setCloseCandidate(null)
    setSaveOutcome(persisted ? 'persisted' : 'memory-only')
  }

  function handleSaveSeparate() {
    const candidate = buildValidatedEntry()
    if (!candidate) {
      setCloseCandidate(null)
      return
    }
    setCloseCandidate(null)
    commitEntry(candidate)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-period-modal-title"
    >
      {/* Dimmed backdrop */}
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]"
      />

      {/* Modal surface */}
      <div className="relative z-10 max-h-[90svh] w-full max-w-md overflow-y-auto rounded-3xl border border-border-soft bg-surface p-6 shadow-modal sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blush-100 text-blush-700">
              <DropletIcon className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="log-period-modal-title"
                className="font-serif text-xl font-medium text-ink"
              >
                {isEditing ? 'Update this episode' : 'Log your period'}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Bas start date zaroori hai · saved locally (unencrypted)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close log period modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted transition hover:bg-surface-muted hover:text-ink"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {saveOutcome === 'persisted' && savedSummary ? (
          <div className="mt-6 space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blush-100 text-blush-700">
              <CheckIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="font-serif text-lg font-medium text-ink">
                {savedSummary.extended
                  ? 'Episode extended ♡'
                  : isEditing
                    ? 'Episode updated ♡'
                    : 'Saved in your browser ♡'}
              </p>
              <p className="mt-1.5 text-sm text-ink-secondary">
                <span className="font-medium text-ink">
                  {savedSummary.startDate}
                </span>
                {savedSummary.endDate ? (
                  <>
                    {' '}
                    to{' '}
                    <span className="font-medium text-ink">
                      {savedSummary.endDate}
                    </span>
                  </>
                ) : (
                  ' (ongoing)'
                )}{' '}
                · {savedSummary.flow} overall flow.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] w-full rounded-2xl bg-blush-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blush-700"
            >
              Done
            </button>
          </div>
        ) : saveOutcome === 'memory-only' && savedSummary ? (
          <div className="mt-6 space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-lavender-100 text-plum-700">
              <InfoIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="font-serif text-lg font-medium text-ink">
                Not saved to browser storage
              </p>
              <p className="mt-1.5 text-sm text-ink-secondary">
                Episode starting{' '}
                <span className="font-medium text-ink">
                  {savedSummary.startDate}
                </span>
                {savedSummary.endDate ? ` to ${savedSummary.endDate}` : ''} sirf
                is session ke memory mein hai — refresh par hat sakta hai.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] w-full rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-white transition hover:bg-ink/90"
            >
              Close
            </button>
          </div>
        ) : closeCandidate ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-lavender-300 bg-lavender-50 p-4">
              <InfoIcon className="mt-0.5 h-5 w-5 shrink-0 text-plum-600" />
              <div className="space-y-1.5 text-sm leading-relaxed text-ink-secondary">
                <p className="font-semibold text-ink">
                  Ye dates kaafi close hain
                </p>
                <p className="text-xs">
                  <strong className="font-semibold text-ink">{startDate}</strong>{' '}
                  is {closeCandidate.gapDays}{' '}
                  {closeCandidate.gapDays === 1 ? 'day' : 'days'} after your{' '}
                  <strong className="font-semibold text-ink">
                    {closeCandidate.target.startDate}
                  </strong>{' '}
                  episode. Ye sirf ek review prompt hai (medical rule nahi) —
                  kya pichle episode ko extend karna hai ya alag save karna hai?
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleExtendExisting}
                className="min-h-[46px] w-full rounded-2xl bg-blush-600 px-4 py-3 text-sm font-semibold text-white shadow-soft transition hover:bg-blush-700"
              >
                Extend {closeCandidate.target.startDate} to{' '}
                {closeCandidate.newEndDate}
              </button>
              <button
                type="button"
                onClick={handleSaveSeparate}
                className="min-h-[44px] w-full rounded-2xl border border-border-strong bg-surface px-4 py-3 text-sm font-medium text-ink transition hover:bg-surface-muted"
              >
                Save as separate episode
              </button>
              <button
                type="button"
                onClick={() => setCloseCandidate(null)}
                className="min-h-[40px] w-full rounded-2xl px-4 py-2 text-xs font-medium text-ink-muted transition hover:text-ink"
              >
                Back to edit dates
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="period-start-date"
                  className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
                >
                  Start Date
                </label>
                <input
                  id="period-start-date"
                  type="date"
                  value={startDate}
                  max={todayDate}
                  onChange={(event) => {
                    setStartDate(event.target.value)
                    clearFeedback()
                  }}
                  required
                  aria-invalid={validationError !== null}
                  className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
                />
              </div>

              <div>
                <label
                  htmlFor="period-end-date"
                  className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
                >
                  End Date (optional)
                </label>
                <input
                  id="period-end-date"
                  type="date"
                  value={endDate}
                  min={isValidDateString(startDate) ? startDate : undefined}
                  max={todayDate}
                  onChange={(event) => {
                    setEndDate(event.target.value)
                    clearFeedback()
                  }}
                  className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-2xl border border-border-soft bg-surface-muted/60 px-4 py-2.5 text-xs text-ink-secondary">
              {liveDuration !== null ? (
                <span>
                  Episode duration:{' '}
                  <strong className="font-semibold text-ink">
                    {liveDuration} {liveDuration === 1 ? 'day' : 'days'}
                  </strong>{' '}
                  (inclusive)
                </span>
              ) : (
                <span>
                  End date blank chhod sakti ho — baad mein add kar lena.
                </span>
              )}
              {endDate !== '' && (
                <button
                  type="button"
                  onClick={() => {
                    setEndDate('')
                    clearFeedback()
                  }}
                  className="shrink-0 font-semibold text-blush-700 underline-offset-2 hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            {validationError && (
              <p
                role="alert"
                className="rounded-2xl border border-blush-300 bg-blush-50 px-4 py-2.5 text-xs font-medium text-blush-700"
              >
                {validationError}
              </p>
            )}

            <div>
              <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                Overall Flow Level
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                {PERIOD_FLOW_OPTIONS.map((option) => {
                  const isActive = flow === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setFlow(option.value)}
                      aria-pressed={isActive}
                      className={`min-h-[58px] rounded-2xl border px-3.5 py-3 text-left transition ${
                        isActive
                          ? 'border-blush-400 bg-blush-50 text-blush-700 ring-1 ring-blush-300'
                          : 'border-border-soft bg-surface text-ink-secondary hover:border-blush-200 hover:bg-blush-50/40'
                      }`}
                    >
                      <p className="text-sm font-medium">{option.label}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {option.description}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] flex-1 rounded-2xl border border-border-soft bg-surface px-4 py-3 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[46px] flex-1 rounded-2xl bg-blush-600 px-4 py-3 text-sm font-semibold text-white shadow-soft transition hover:bg-blush-700"
              >
                {isEditing ? 'Save Changes' : 'Save Episode'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
