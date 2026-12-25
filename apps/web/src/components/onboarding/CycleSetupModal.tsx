import {
  CYCLE_PREDICTION_DISCLAIMER,
  compareDateStrings,
  isValidDateString,
} from '@period-tracker/shared'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { MAX_DISPLAY_NAME_LENGTH } from '../../lib/storage'
import type {
  CyclePreferences,
  CycleRegularity,
  DateString,
  HeightPreference,
  HeightUnit,
  WeightPreference,
  WeightUnit,
} from '../../types/tracker'
import { DaisySprig } from '../ui/Botanicals'
import { CloseIcon } from '../ui/Icons'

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

function parseOptionalPositiveInt(
  raw: string,
  min = 1,
): number | null | 'invalid' {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  if (!/^\d+$/.test(trimmed)) return 'invalid'

  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < min) return 'invalid'

  return parsed
}

function parseOptionalFloat(
  raw: string,
  min: number,
  max: number,
): number | null | 'invalid' {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num < min || num > max) return 'invalid'
  return Math.round(num * 10) / 10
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
  const [heightUnit, setHeightUnit] = useState<HeightUnit>(
    initialPreferences.height?.unit ?? 'cm',
  )
  const [heightCmInput, setHeightCmInput] = useState(
    initialPreferences.height?.unit === 'cm'
      ? String(initialPreferences.height.cm)
      : '',
  )
  const [heightFeetInput, setHeightFeetInput] = useState(
    initialPreferences.height?.unit === 'ft-in'
      ? String(initialPreferences.height.feet)
      : '',
  )
  const [heightInchesInput, setHeightInchesInput] = useState(
    initialPreferences.height?.unit === 'ft-in'
      ? String(initialPreferences.height.inches)
      : '',
  )
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(
    initialPreferences.weight?.unit ?? 'kg',
  )
  const [weightInput, setWeightInput] = useState(
    initialPreferences.weight ? String(initialPreferences.weight.value) : '',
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
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<
    | 'heightCm'
    | 'heightFtIn'
    | 'weight'
    | 'lastPeriodStart'
    | 'periodDuration'
    | 'cycleLength'
    | null
  >(null)

  useDialogFocus({
    isOpen: true,
    containerRef: dialogRef,
    onClose,
  })

  function clearError() {
    setErrorMessage(null)
    setErrorField(null)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = displayNameInput.trim()
    const displayName =
      trimmedName.length > 0
        ? trimmedName.slice(0, MAX_DISPLAY_NAME_LENGTH)
        : null

    let height: HeightPreference | null = null
    if (heightUnit === 'cm') {
      const parsedCm = parseOptionalFloat(heightCmInput, 50, 300)
      if (parsedCm === 'invalid') {
        setErrorMessage(
          'Height (cm) 50 aur 300 ke beech honi chahiye, ya blank chhod do.',
        )
        setErrorField('heightCm')
        return
      }
      if (parsedCm !== null) {
        height = { unit: 'cm', cm: parsedCm }
      }
    } else {
      const hasAny =
        heightFeetInput.trim() !== '' || heightInchesInput.trim() !== ''
      if (hasAny) {
        const parsedFeet = parseOptionalPositiveInt(heightFeetInput, 2)
        const parsedInches =
          heightInchesInput.trim() === ''
            ? 0
            : parseOptionalFloat(heightInchesInput, 0, 11.9)
        if (
          parsedFeet === 'invalid' ||
          parsedFeet === null ||
          parsedFeet > 9 ||
          parsedInches === 'invalid' ||
          parsedInches === null
        ) {
          setErrorMessage(
            'Height (ft/in) mein feet 2–9 aur inches 0–11.9 hone chahiye, ya blank chhod do.',
          )
          setErrorField('heightFtIn')
          return
        }
        height = { unit: 'ft-in', feet: parsedFeet, inches: parsedInches }
      }
    }

    let weight: WeightPreference | null = null
    const parsedWeight = parseOptionalFloat(weightInput, 1, 500)
    if (parsedWeight === 'invalid') {
      setErrorMessage(
        `Weight (${weightUnit}) 1 aur 500 ke beech hona chahiye, ya blank chhod do.`,
      )
      setErrorField('weight')
      return
    }
    if (parsedWeight !== null) {
      weight = { unit: weightUnit, value: parsedWeight }
    }

    let validatedStartDate: DateString | null = null
    if (!hasExistingRecords && lastPeriodStart.trim() !== '') {
      if (!isValidDateString(lastPeriodStart)) {
        setErrorMessage('Please enter a valid last period start date.')
        setErrorField('lastPeriodStart')
        return
      }
      if (compareDateStrings(lastPeriodStart, todayDate) > 0) {
        setErrorMessage(
          `Last period start date future mein nahi ho sakti (on or before ${todayDate}).`,
        )
        setErrorField('lastPeriodStart')
        return
      }
      validatedStartDate = lastPeriodStart
    }

    const parsedDuration = parseOptionalPositiveInt(periodDurationInput)
    if (parsedDuration === 'invalid') {
      setErrorMessage(
        'Usual period duration ek whole number (1 ya zyada) hona chahiye, ya blank chhod do.',
      )
      setErrorField('periodDuration')
      return
    }

    const parsedCycleLength = parseOptionalPositiveInt(cycleLengthInput)
    if (parsedCycleLength === 'invalid') {
      setErrorMessage(
        'Usual cycle length ek whole number (1 ya zyada) hona chahiye, ya blank chhod do.',
      )
      setErrorField('cycleLength')
      return
    }

    onSave({
      preferences: {
        displayName,
        height,
        weight,
        usualPeriodDurationDays: parsedDuration,
        usualCycleLengthDays: parsedCycleLength,
        regularity,
        onboardingCompleted: true,
        profilePromptDismissed: true,
        showOvulationEstimates: initialPreferences.showOvulationEstimates,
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
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]"
      />

      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative z-10 max-h-[90svh] w-full max-w-lg overflow-y-auto rounded-[28px] border border-border-soft bg-surface p-5 shadow-modal sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-sage-200 bg-sage-50">
              <DaisySprig className="h-8 w-8" />
            </div>
            <div>
              <h2
                id="cycle-setup-modal-title"
                className="font-serif text-xl font-medium text-burgundy-700"
              >
                {hasExistingRecords
                  ? 'Complete your profile ♡'
                  : "Let's set up your space ♡"}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Sab optional hai — jo pata ho woh bharo, baaki skip kar do.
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
              data-dialog-initial-focus
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              placeholder="e.g., Ananya, Sam, or leave blank"
              value={displayNameInput}
              onChange={(event) => {
                setDisplayNameInput(event.target.value)
                clearError()
              }}
              className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200"
            />
          </div>

          {/* Optional height & weight (strictly personal profile; never used in calculations) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor={
                    heightUnit === 'cm' ? 'setup-height-cm' : 'setup-height-ft'
                  }
                  className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
                >
                  Height (optional)
                </label>
                <div
                  role="group"
                  aria-label="Height unit"
                  className="inline-flex rounded-full border border-border-soft bg-surface-muted p-0.5 text-[11px]"
                >
                  {(['cm', 'ft-in'] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => {
                        setHeightUnit(unit)
                        clearError()
                      }}
                      aria-pressed={heightUnit === unit}
                      className={`min-h-[32px] rounded-full px-3 py-1 font-medium transition ${
                        heightUnit === unit
                          ? 'bg-sage-700 text-surface shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {unit === 'cm' ? 'cm' : 'ft/in'}
                    </button>
                  ))}
                </div>
              </div>
              {heightUnit === 'cm' ? (
                <input
                  id="setup-height-cm"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min={50}
                  max={300}
                  placeholder="e.g., 162"
                  value={heightCmInput}
                  onChange={(event) => {
                    setHeightCmInput(event.target.value)
                    clearError()
                  }}
                  aria-invalid={errorField === 'heightCm'}
                  aria-describedby={
                    errorField === 'heightCm' ? 'cycle-setup-error' : undefined
                  }
                  className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
                />
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input
                    id="setup-height-ft"
                    type="number"
                    inputMode="numeric"
                    min={2}
                    max={9}
                    step={1}
                    placeholder="ft"
                    aria-label="Height feet"
                    value={heightFeetInput}
                    onChange={(event) => {
                      setHeightFeetInput(event.target.value)
                      clearError()
                    }}
                    aria-invalid={errorField === 'heightFtIn'}
                    aria-describedby={
                      errorField === 'heightFtIn'
                        ? 'cycle-setup-error'
                        : undefined
                    }
                    className="min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-3 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
                  />
                  <input
                    id="setup-height-in"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={11.9}
                    step="0.5"
                    placeholder="in"
                    aria-label="Height inches"
                    value={heightInchesInput}
                    onChange={(event) => {
                      setHeightInchesInput(event.target.value)
                      clearError()
                    }}
                    aria-invalid={errorField === 'heightFtIn'}
                    aria-describedby={
                      errorField === 'heightFtIn'
                        ? 'cycle-setup-error'
                        : undefined
                    }
                    className="min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-3 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
                  />
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="setup-weight"
                  className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
                >
                  Weight (optional)
                </label>
                <div
                  role="group"
                  aria-label="Weight unit"
                  className="inline-flex rounded-full border border-border-soft bg-surface-muted p-0.5 text-[11px]"
                >
                  {(['kg', 'lb'] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => {
                        setWeightUnit(unit)
                        clearError()
                      }}
                      aria-pressed={weightUnit === unit}
                      className={`min-h-[32px] rounded-full px-3 py-1 font-medium transition ${
                        weightUnit === unit
                          ? 'bg-sage-700 text-surface shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="setup-weight"
                type="number"
                inputMode="decimal"
                step="0.1"
                min={1}
                max={500}
                placeholder={weightUnit === 'kg' ? 'e.g., 55' : 'e.g., 121'}
                value={weightInput}
                onChange={(event) => {
                  setWeightInput(event.target.value)
                  clearError()
                }}
                aria-invalid={errorField === 'weight'}
                aria-describedby={
                  errorField === 'weight' ? 'cycle-setup-error' : undefined
                }
                className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
              />
            </div>
          </div>
          <p className="-mt-2 text-[11px] text-ink-muted">
            Height aur weight sirf personal profile ke liye hain — cycle ya
            ovulation estimates mein use nahi hote.
          </p>

          {/* Last period start date — skipped if a period is already logged */}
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
                  clearError()
                }}
                aria-invalid={errorField === 'lastPeriodStart'}
                aria-describedby={
                  errorField === 'lastPeriodStart'
                    ? 'cycle-setup-error'
                    : undefined
                }
                className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
              />
            </div>
          )}

          {/* Usual period duration */}
          <div>
            <label
              htmlFor="setup-period-duration"
              className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
            >
              {questionNumber++}. Usual period duration in days (optional)
            </label>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Bleeding generally kitne din rehti hai (preference only — actual
              duration logged dates se aati hai).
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
                clearError()
              }}
              aria-invalid={errorField === 'periodDuration'}
              aria-describedby={
                errorField === 'periodDuration'
                  ? 'cycle-setup-error'
                  : undefined
              }
              className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
            />
          </div>

          {/* Usual cycle length */}
          <div>
            <label
              htmlFor="setup-cycle-length"
              className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
            >
              {questionNumber++}. Usual cycle length in days (optional)
            </label>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Ek period start se agle start tak ke days. Sirf starting estimate
              ke liye jab tak real history na ban jaye.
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
                clearError()
              }}
              aria-invalid={errorField === 'cycleLength'}
              aria-describedby={
                errorField === 'cycleLength' ? 'cycle-setup-error' : undefined
              }
              className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
            />
          </div>

          {/* Cycle regularity */}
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
                    className={`min-h-[56px] rounded-2xl border px-3.5 py-2.5 text-left transition ${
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
              id="cycle-setup-error"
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
                className="min-h-[44px] rounded-full border border-border-soft bg-surface px-4 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Abhi skip karo
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-full border border-border-soft bg-surface px-4 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-full bg-burgundy-700 px-6 py-2.5 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
            >
              Save Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
