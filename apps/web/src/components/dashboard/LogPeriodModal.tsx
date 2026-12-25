import {
  CLOSE_START_REVIEW_GAP_DAYS,
  calculatePeriodDuration,
  compareDateStrings,
  diffInDays,
  episodesOverlap,
  isValidDateString,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import type { DateString, PeriodLogEntry } from '../../types/tracker'
import { WhiteBlossom } from '../ui/Botanicals'
import { CheckIcon, CloseIcon, InfoIcon } from '../ui/Icons'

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

const READABLE_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatReadableDate(date: DateString): string {
  if (!isValidDateString(date)) return date
  return READABLE_DATE_FORMATTER.format(new Date(parseDateToUtcMs(date)))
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

  const dialogRef = useRef<HTMLDivElement | null>(null)
  // Local modal state kept completely separate from SymptomLogger.
  const [startDate, setStartDate] = useState<DateString>(initialStartDate)
  const [endDate, setEndDate] = useState<string>(initialEndDate)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [validationField, setValidationField] = useState<
    'startDate' | 'endDate' | null
  >(null)
  const [closeCandidate, setCloseCandidate] =
    useState<CloseDateCandidate | null>(null)
  const [saveOutcome, setSaveOutcome] = useState<SaveOutcome>('none')
  const [savedSummary, setSavedSummary] = useState<{
    startDate: DateString
    endDate?: DateString
    extended: boolean
  } | null>(null)

  useDialogFocus({
    isOpen: true,
    containerRef: dialogRef,
    onClose,
  })

  const liveDuration =
    isEditing &&
    isValidDateString(startDate) &&
    endDate.trim() !== '' &&
    isValidDateString(endDate)
      ? calculatePeriodDuration({ startDate, endDate })
      : null

  function clearFeedback() {
    setValidationError(null)
    setValidationField(null)
    setCloseCandidate(null)
  }

  function buildValidatedEntry(): PeriodLogEntry | null {
    if (!isValidDateString(startDate)) {
      setValidationError('Please enter a valid start date in YYYY-MM-DD format.')
      setValidationField('startDate')
      return null
    }

    if (compareDateStrings(startDate, todayDate) > 0) {
      setValidationError(
        `Future dates log nahi kar sakte. Please choose ${todayDate} or earlier.`,
      )
      setValidationField('startDate')
      return null
    }

    const trimmedEndDate = isEditing ? endDate.trim() : ''
    let validatedEndDate: DateString | undefined

    if (trimmedEndDate !== '') {
      if (!isValidDateString(trimmedEndDate)) {
        setValidationError('Please enter a valid end date in YYYY-MM-DD format.')
        setValidationField('endDate')
        return null
      }

      if (compareDateStrings(trimmedEndDate, startDate) < 0) {
        setValidationError('End date start date se pehle nahi ho sakti.')
        setValidationField('endDate')
        return null
      }

      if (compareDateStrings(trimmedEndDate, todayDate) > 0) {
        setValidationError(
          `End date future mein nahi ho sakti (${todayDate} ya pehle choose karo).`,
        )
        setValidationField('endDate')
        return null
      }

      validatedEndDate = trimmedEndDate
    }

    // Preserve any existing read-only legacyOverallFlow when editing an older v1/v2 record.
    const candidate: PeriodLogEntry = {
      startDate,
      ...(validatedEndDate ? { endDate: validatedEndDate } : {}),
      ...(editingRecord?.legacyOverallFlow
        ? { legacyOverallFlow: editingRecord.legacyOverallFlow }
        : {}),
    }

    const otherRecords = isEditing
      ? existingRecords.filter(
          (record) => record.startDate !== editingRecord.startDate,
        )
      : existingRecords

    if (
      (!isEditing || startDate !== editingRecord.startDate) &&
      otherRecords.some((record) => record.startDate === startDate)
    ) {
      setValidationError(
        `${startDate} par ek period pehle se logged hai. Koi aur date choose karo ya usse edit karo.`,
      )
      setValidationField('startDate')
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
        `Ye dates existing period (${range}) ke saath overlap ho rahi hain. Us period ki end date edit karo.`,
      )
      setValidationField('startDate')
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
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]"
      />

      {/* Modal surface */}
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative z-10 max-h-[90svh] w-full max-w-md overflow-y-auto rounded-[28px] border border-border-soft bg-surface p-5 shadow-modal sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-dusty-200 bg-dusty-50">
              <WhiteBlossom className="h-7 w-7" />
            </div>
            <div>
              <h2
                id="log-period-modal-title"
                className="font-serif text-xl font-medium text-burgundy-700"
              >
                {isEditing ? 'Update this period' : 'Log your period'}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {isEditing
                  ? 'Start date ya optional end date update karo · saved locally'
                  : 'Period start date confirm karo · saved locally (unencrypted)'}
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
                {savedSummary.extended || isEditing
                  ? 'Period updated ♡'
                  : 'Saved in your browser ♡'}
              </p>
              <p className="mt-1.5 text-sm text-ink-secondary">
                <span className="font-medium text-ink">
                  {formatReadableDate(savedSummary.startDate)}
                </span>{' '}
                <span className="font-mono text-xs text-ink-muted">
                  ({savedSummary.startDate})
                </span>
                {savedSummary.endDate ? (
                  <>
                    {' '}
                    to{' '}
                    <span className="font-medium text-ink">
                      {formatReadableDate(savedSummary.endDate)}
                    </span>
                  </>
                ) : (
                  ' · Period start logged'
                )}
              </p>
              <p className="mt-2 text-xs text-ink-muted">
                Daily flow alag se Daily Check-in mein log kar sakti ho.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] w-full rounded-full bg-burgundy-700 px-4 py-3 text-sm font-semibold text-surface transition hover:bg-burgundy-800"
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
                Period starting{' '}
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
            <div className="flex items-start gap-3 rounded-2xl border border-sage-300 bg-sage-50 p-4">
              <InfoIcon className="mt-0.5 h-5 w-5 shrink-0 text-sage-700" />
              <div className="space-y-1.5 text-sm leading-relaxed text-ink-secondary">
                <p className="font-semibold text-burgundy-700">
                  Ye dates kaafi close hain
                </p>
                <p className="text-xs">
                  <strong className="font-semibold text-ink">{startDate}</strong>{' '}
                  is {closeCandidate.gapDays}{' '}
                  {closeCandidate.gapDays === 1 ? 'day' : 'days'} after your{' '}
                  <strong className="font-semibold text-ink">
                    {closeCandidate.target.startDate}
                  </strong>{' '}
                  period. Ye sirf ek review prompt hai (medical rule nahi) — kya
                  pichle period ko extend karna hai ya alag save karna hai?
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleExtendExisting}
                className="min-h-[46px] w-full rounded-full bg-burgundy-700 px-4 py-3 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
              >
                Extend {closeCandidate.target.startDate} to{' '}
                {closeCandidate.newEndDate}
              </button>
              <button
                type="button"
                onClick={handleSaveSeparate}
                className="min-h-[44px] w-full rounded-full border border-border-strong bg-surface px-4 py-3 text-sm font-medium text-ink transition hover:bg-surface-muted"
              >
                Save as separate period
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
            {isEditing ? (
              <>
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
                      data-dialog-initial-focus
                      value={startDate}
                      max={todayDate}
                      onChange={(event) => {
                        setStartDate(event.target.value)
                        clearFeedback()
                      }}
                      required
                      aria-invalid={validationField === 'startDate'}
                      aria-describedby={
                        validationError && validationField === 'startDate'
                          ? 'log-period-validation-error'
                          : undefined
                      }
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
                      aria-invalid={validationField === 'endDate'}
                      aria-describedby={
                        validationError && validationField === 'endDate'
                          ? 'log-period-validation-error'
                          : undefined
                      }
                      className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-2xl border border-border-soft bg-surface-muted/60 px-4 py-2.5 text-xs text-ink-secondary">
                  {liveDuration !== null ? (
                    <span>
                      Period duration:{' '}
                      <strong className="font-semibold text-ink">
                        {liveDuration} {liveDuration === 1 ? 'day' : 'days'}
                      </strong>{' '}
                      (inclusive)
                    </span>
                  ) : (
                    <span>
                      End date blank chhod sakti ho — historical end dates safe
                      rehte hain.
                    </span>
                  )}
                  {endDate !== '' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEndDate('')
                        clearFeedback()
                      }}
                      aria-label="Clear end date"
                      className="inline-flex min-h-[36px] shrink-0 items-center rounded-xl px-2 font-semibold text-blush-700 underline-offset-2 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl border border-dusty-200 bg-dusty-50 px-4 py-3.5 text-sm text-ink-secondary">
                  <p className="text-[11px] font-semibold tracking-wider text-burgundy-700 uppercase">
                    Selected Period Start
                  </p>
                  <p className="mt-1 font-serif text-lg font-medium text-burgundy-700">
                    {formatReadableDate(startDate)}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Confirm that a period started on{' '}
                    <span className="font-mono font-medium text-ink">
                      {startDate}
                    </span>
                    . Zaroorat ho toh date neeche change kar sakti ho.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="period-start-date"
                    className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
                  >
                    Period Start Date
                  </label>
                  <input
                    id="period-start-date"
                    type="date"
                    data-dialog-initial-focus
                    value={startDate}
                    max={todayDate}
                    onChange={(event) => {
                      setStartDate(event.target.value)
                      clearFeedback()
                    }}
                    required
                    aria-invalid={validationField === 'startDate'}
                    aria-describedby={
                      validationError && validationField === 'startDate'
                        ? 'log-period-validation-error'
                        : undefined
                    }
                    className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
                  />
                </div>
              </>
            )}

            <div className="flex items-start gap-2.5 rounded-2xl border border-lavender-200 bg-lavender-50/75 px-4 py-3 text-xs leading-relaxed text-ink-secondary">
              <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-plum-600" />
              <p>
                {isEditing ? (
                  <>
                    Period dates edit karne se tumhare{' '}
                    <strong className="font-semibold text-ink">
                      daily flow, mood aur symptoms
                    </strong>{' '}
                    apni original dates par safe rahenge — woh move ya delete
                    nahi hote.
                  </>
                ) : (
                  <>
                    Flow roz change hota hai — daily flow (No bleeding,
                    Spotting, Light, Medium, Heavy) aap{' '}
                    <strong className="font-semibold text-ink">
                      Daily Check-in
                    </strong>{' '}
                    mein har date ke liye alag se log kar sakti ho.
                  </>
                )}
              </p>
            </div>

            {editingRecord?.legacyOverallFlow && (
              <p className="text-[11px] text-ink-muted">
                Older overall note preserved (read-only):{' '}
                <strong className="font-medium capitalize text-ink-secondary">
                  {editingRecord.legacyOverallFlow}
                </strong>
                . Ye daily flow entries mein convert nahi hota.
              </p>
            )}

            {validationError && (
              <p
                id="log-period-validation-error"
                role="alert"
                className="rounded-2xl border border-blush-300 bg-blush-50 px-4 py-2.5 text-xs font-medium text-blush-700"
              >
                {validationError}
              </p>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] flex-1 rounded-full border border-border-soft bg-surface px-4 py-3 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[46px] flex-1 rounded-full bg-burgundy-700 px-4 py-3 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
              >
                {isEditing ? 'Save Changes' : 'Confirm Period Start'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
