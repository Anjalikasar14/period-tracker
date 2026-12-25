import { compareDateStrings, isValidDateString } from '@period-tracker/shared'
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
  onClose: () => void
  onSave: (entry: PeriodLogEntry) => boolean
}

type SaveOutcome = 'none' | 'persisted' | 'memory-only'

export function LogPeriodModal({
  defaultDate,
  todayDate,
  onClose,
  onSave,
}: LogPeriodModalProps) {
  const initialDate =
    compareDateStrings(defaultDate, todayDate) > 0 ? todayDate : defaultDate

  // Local modal state kept completely separate from SymptomLogger.
  const [startDate, setStartDate] = useState<DateString>(initialDate)
  const [flow, setFlow] = useState<PeriodFlowLevel>('medium')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [saveOutcome, setSaveOutcome] = useState<SaveOutcome>('none')

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleDateChange(value: string) {
    setStartDate(value)
    setValidationError(null)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!isValidDateString(startDate)) {
      setValidationError('Please enter a valid date in YYYY-MM-DD format.')
      return
    }

    if (compareDateStrings(startDate, todayDate) > 0) {
      setValidationError(
        `Future dates cannot be logged. Please choose ${todayDate} or an earlier date.`,
      )
      return
    }

    const persisted = onSave({ startDate, flow })
    setSaveOutcome(persisted ? 'persisted' : 'memory-only')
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
        className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]"
      />

      {/* Modal surface */}
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-border-soft bg-surface p-6 shadow-modal sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blush-100 text-blush-600">
              <DropletIcon className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="log-period-modal-title"
                className="text-lg font-semibold text-ink"
              >
                Log Period
              </h2>
              <p className="text-xs text-ink-muted">
                Saved in this browser&apos;s local storage (unencrypted)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close log period modal"
            className="rounded-xl p-2 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {saveOutcome === 'persisted' ? (
          <div className="mt-6 space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blush-100 text-blush-600">
              <CheckIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-base font-semibold text-ink">
                Period log saved in this browser
              </p>
              <p className="mt-1 text-sm text-ink-secondary">
                Start date <span className="font-medium text-ink">{startDate}</span>{' '}
                with <span className="font-medium text-ink">{flow}</span> flow.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl bg-blush-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blush-600"
            >
              Done
            </button>
          </div>
        ) : saveOutcome === 'memory-only' ? (
          <div className="mt-6 space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-lavender-100 text-lavender-700">
              <InfoIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-base font-semibold text-ink">
                Not saved to browser storage
              </p>
              <p className="mt-1 text-sm text-ink-secondary">
                Start date <span className="font-medium text-ink">{startDate}</span>{' '}
                ({flow} flow) is active in memory for this session only and may
                not survive a refresh.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-white transition hover:bg-ink/90"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="period-start-date"
                className="block text-xs font-semibold tracking-wide text-ink-muted uppercase"
              >
                Start Date
              </label>
              <input
                id="period-start-date"
                type="date"
                value={startDate}
                max={todayDate}
                onChange={(event) => handleDateChange(event.target.value)}
                required
                aria-invalid={validationError !== null}
                aria-describedby={
                  validationError ? 'period-start-date-error' : undefined
                }
                className="mt-2 w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink outline-none transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-500"
              />
              {validationError && (
                <p
                  id="period-start-date-error"
                  role="alert"
                  className="mt-2 text-xs font-medium text-blush-700"
                >
                  {validationError}
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                Flow Level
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
                      className={`rounded-2xl border px-3.5 py-3 text-left transition ${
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
                className="flex-1 rounded-2xl border border-border-soft bg-surface px-4 py-3 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-2xl bg-blush-500 px-4 py-3 text-sm font-semibold text-white shadow-soft transition hover:bg-blush-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blush-500"
              >
                Save Period
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
