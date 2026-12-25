import {
  CYCLE_PREDICTION_DISCLAIMER,
  compareDateStrings,
  isValidDateString,
} from '@period-tracker/shared'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { MAX_DISPLAY_NAME_LENGTH } from '../../lib/storage'
import type {
  CyclePreferences,
  CycleRegularity,
  DateString,
} from '../../types/tracker'
import { CloseIcon, CrescentIcon } from '../ui/Icons'

type CycleSetupModalProps = {
  todayDate: DateString
  initialPreferences: CyclePreferences
  hasExistingRecords: boolean
  onSkip: () => void
  onClose: () => void
  onSave: (payload: {
    preferences: CyclePreferences
    lastPeriodStartDate: DateString | null
  }) => void
}

const REGULARITY_OPTIONS: {
  value: CycleRegularity
  label: string
  description: string
}[] = [
  {
    value: 'regular',
    label: 'Regular',
    description: 'Usually similar length between periods',
  },
  {
    value: 'somewhat_irregular',
    label: 'Somewhat irregular',
    description: 'Sometimes shifts by several days',
  },
  {
    value: 'often_irregular',
    label: 'Often irregular',
    description: 'Length changes noticeably month to month',
  },
  {
    value: 'unsure',
    label: 'Unsure',
    description: 'Still learning or not tracked closely yet',
  },
]

function parseOptionalPositiveInt(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  if (!/^\d+$/.test(trimmed)) return 'invalid'

  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < 1) return 'invalid'

  return parsed
}

export function CycleSetupModal({
  todayDate,
  initialPreferences,
  hasExistingRecords,
  onSkip,
  onClose,
  onSave,
}: CycleSetupModalProps) {
  const [displayNameInput, setDisplayNameInput] = useState(
    initialPreferences.displayName ?? '',
  )
  const [lastPeriodStart, setLastPeriodStart] = useState('')
  const [periodDurationInput, setPeriodDurationInput] = useState(
    initialPreferences.usualPeriodDurationDays !== null
      ? String(initialPreferences.usualPeriodDurationDays)
      : '',
  )
  const [cycleLengthInput, setCycleLengthInput] = useState(
    initialPreferences.usualCycleLengthDays !== null
      ? String(initialPreferences.usualCycleLengthDays)
      : '',
  )
  const [regularity, setRegularity] = useState<CycleRegularity | null>(
    initialPreferences.regularity,
  )
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = displayNameInput.trim()
    const displayName =
      trimmedName.length > 0
        ? trimmedName.slice(0, MAX_DISPLAY_NAME_LENGTH)
        : null

    let validatedStartDate: DateString | null = null
    if (lastPeriodStart.trim() !== '') {
      if (!isValidDateString(lastPeriodStart)) {
        setErrorMessage('Please enter a valid last period start date.')
        return
      }
      if (compareDateStrings(lastPeriodStart, todayDate) > 0) {
        setErrorMessage(
          `Last period start date future mein nahi ho sakti (on or before ${todayDate}).`,
        )
        return
      }
      validatedStartDate = lastPeriodStart
    }

    const parsedDuration = parseOptionalPositiveInt(periodDurationInput)
    if (parsedDuration === 'invalid') {
      setErrorMessage(
        'Usual period duration ek whole number (1 ya zyada) hona chahiye, ya blank chhod do.',
      )
      return
    }

    const parsedCycleLength = parseOptionalPositiveInt(cycleLengthInput)
    if (parsedCycleLength === 'invalid') {
      setErrorMessage(
        'Usual cycle length ek whole number (1 ya zyada) hona chahiye, ya blank chhod do.',
      )
      return
    }

    onSave({
      preferences: {
        displayName,
        usualPeriodDurationDays: parsedDuration,
        usualCycleLengthDays: parsedCycleLength,
        regularity,
        onboardingCompleted: true,
      },
      lastPeriodStartDate: validatedStartDate,
    })
  }

  let questionNumber = 1

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cycle-setup-modal-title"
    >
      <button
        type="button"
        aria-label="Close setup modal"
        onClick={onClose}
        className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]"
      />

      <div className="relative z-10 max-h-[90svh] w-full max-w-lg overflow-y-auto rounded-3xl border border-border-soft bg-surface p-6 shadow-modal sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lavender-100 text-plum-700">
              <CrescentIcon className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="cycle-setup-modal-title"
                className="font-serif text-xl font-medium text-ink"
              >
                {hasExistingRecords
                  ? 'Your cycle preferences'
                  : "Let's set up your space ♡"}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Your cycle, your pace. Jo pata ho woh bharo, baaki skip kar do.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close cycle setup"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted transition hover:bg-surface-muted hover:text-ink"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          {/* Optional display name / nickname */}
          <div>
            <label
              htmlFor="setup-display-name"
              className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
            >
              Display Name / Nickname (optional)
            </label>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Greeting ko thoda personal banane ke liye. Blank chhodne par
              &ldquo;Welcome back ♡&rdquo; dikhega.
            </p>
            <input
              id="setup-display-name"
              type="text"
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              placeholder="e.g., Ananya, Sam, or leave blank"
              value={displayNameInput}
              onChange={(event) => {
                setDisplayNameInput(event.target.value)
                setErrorMessage(null)
              }}
              className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200"
            />
          </div>

          {/* Question 1: Last period start date */}
          {!hasExistingRecords && (
            <div>
              <label
                htmlFor="setup-last-period-date"
                className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
              >
                {questionNumber++}. Last period start date (optional)
              </label>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Most recent period ka first day. Agar bharogi toh ye tumhari
                first period entry ke roop mein save hoga.
              </p>
              <input
                id="setup-last-period-date"
                type="date"
                value={lastPeriodStart}
                max={todayDate}
                onChange={(event) => {
                  setLastPeriodStart(event.target.value)
                  setErrorMessage(null)
                }}
                className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200"
              />
            </div>
          )}

          {/* Question 2: Usual period duration */}
          <div>
            <label
              htmlFor="setup-period-duration"
              className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
            >
              {questionNumber++}. Usual period duration in days (optional)
            </label>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Bleeding generally kitne din rehti hai. Ye sirf ek preference hai —
              actual history logged start/end dates se calculate hoti hai.
            </p>
            <input
              id="setup-period-duration"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="e.g., 5"
              value={periodDurationInput}
              onChange={(event) => {
                setPeriodDurationInput(event.target.value)
                setErrorMessage(null)
              }}
              className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200"
            />
          </div>

          {/* Question 3: Usual cycle length */}
          <div>
            <label
              htmlFor="setup-cycle-length"
              className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
            >
              {questionNumber++}. Usual cycle length in days (optional)
            </label>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Ek period ke start se agle period ke start tak ke days. Historical
              stats se alag rakha jaata hai — sirf initial estimate ke liye.
            </p>
            <input
              id="setup-cycle-length"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="e.g., 28"
              value={cycleLengthInput}
              onChange={(event) => {
                setCycleLengthInput(event.target.value)
                setErrorMessage(null)
              }}
              className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200"
            />
          </div>

          {/* Question 4: Cycle regularity */}
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
              {questionNumber}. Cycle regularity (optional)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Estimates ki confidence ko honest rakhne ke liye — ye koi medical
              label nahi hai.
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {REGULARITY_OPTIONS.map((option) => {
                const isActive = regularity === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() =>
                      setRegularity(isActive ? null : option.value)
                    }
                    aria-pressed={isActive}
                    className={`min-h-[58px] rounded-2xl border px-3.5 py-2.5 text-left transition ${
                      isActive
                        ? 'border-lavender-400 bg-lavender-50 text-plum-700 ring-1 ring-lavender-300'
                        : 'border-border-soft bg-surface text-ink-secondary hover:border-lavender-200 hover:bg-lavender-50/45'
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

          {errorMessage && (
            <p
              role="alert"
              className="rounded-2xl border border-blush-300 bg-blush-50 px-4 py-2.5 text-xs font-medium text-blush-700"
            >
              {errorMessage}
            </p>
          )}

          <p className="text-[11px] leading-relaxed text-ink-muted">
            {CYCLE_PREDICTION_DISCLAIMER}
          </p>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            {!initialPreferences.onboardingCompleted && (
              <button
                type="button"
                onClick={onSkip}
                className="min-h-[44px] rounded-2xl border border-border-soft bg-surface px-4 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Abhi skip karo
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-2xl border border-border-soft bg-surface px-4 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-2xl bg-blush-600 px-5 py-2.5 text-sm font-semibold text-white shadow-soft transition hover:bg-blush-700"
            >
              Save setup
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
