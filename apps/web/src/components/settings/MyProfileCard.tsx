import { useState } from 'react'
import type { FormEvent } from 'react'
import { MAX_DISPLAY_NAME_LENGTH } from '../../lib/storage'
import type {
  CyclePreferences,
  CycleRegularity,
  HeightPreference,
  HeightUnit,
  WeightPreference,
  WeightUnit,
} from '../../types/tracker'
import { HeartDoodle, LeafSprig, RibbonTape } from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { CheckIcon, InfoIcon } from '../ui/Icons'

type MyProfileCardProps = {
  preferences: CyclePreferences
  onSavePreferences: (nextPreferences: CyclePreferences) => boolean
}

const REGULARITY_OPTIONS: {
  value: CycleRegularity
  label: string
  description: string
}[] = [
  {
    value: 'regular',
    label: 'Regular',
    description: 'Usually similar length',
  },
  {
    value: 'somewhat_irregular',
    label: 'Somewhat irregular',
    description: 'Shifts by several days',
  },
  {
    value: 'often_irregular',
    label: 'Often irregular',
    description: 'Varies noticeably',
  },
  {
    value: 'unsure',
    label: 'Unsure',
    description: 'Still getting to know it',
  },
]

function parseOptionalInt(raw: string, min = 1): number | null | 'invalid' {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  if (!/^\d+$/.test(trimmed)) return 'invalid'
  const num = Number(trimmed)
  if (!Number.isInteger(num) || num < min) return 'invalid'
  return num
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

export function MyProfileCard({
  preferences,
  onSavePreferences,
}: MyProfileCardProps) {
  const [displayNameInput, setDisplayNameInput] = useState(
    preferences.displayName ?? '',
  )
  const [heightUnit, setHeightUnit] = useState<HeightUnit>(
    preferences.height?.unit ?? 'cm',
  )
  const [heightCmInput, setHeightCmInput] = useState(
    preferences.height?.unit === 'cm' ? String(preferences.height.cm) : '',
  )
  const [heightFeetInput, setHeightFeetInput] = useState(
    preferences.height?.unit === 'ft-in' ? String(preferences.height.feet) : '',
  )
  const [heightInchesInput, setHeightInchesInput] = useState(
    preferences.height?.unit === 'ft-in'
      ? String(preferences.height.inches)
      : '',
  )
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(
    preferences.weight?.unit ?? 'kg',
  )
  const [weightInput, setWeightInput] = useState(
    preferences.weight ? String(preferences.weight.value) : '',
  )
  const [durationInput, setDurationInput] = useState(
    preferences.usualPeriodDurationDays !== null
      ? String(preferences.usualPeriodDurationDays)
      : '',
  )
  const [cycleLengthInput, setCycleLengthInput] = useState(
    preferences.usualCycleLengthDays !== null
      ? String(preferences.usualCycleLengthDays)
      : '',
  )
  const [regularity, setRegularity] = useState<CycleRegularity | null>(
    preferences.regularity,
  )
  const [showOvulationEstimates, setShowOvulationEstimates] = useState(
    preferences.showOvulationEstimates,
  )

  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<
    | 'heightCm'
    | 'heightFtIn'
    | 'weight'
    | 'periodDuration'
    | 'cycleLength'
    | null
  >(null)
  const [saveOutcome, setSaveOutcome] = useState<
    'none' | 'persisted' | 'memory-only'
  >('none')

  function clearFeedback() {
    setErrorMessage(null)
    setErrorField(null)
    setSaveOutcome('none')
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
        setErrorMessage('Height (cm) 50 aur 300 ke beech honi chahiye, ya blank chhod do.')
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
        const parsedFeet = parseOptionalInt(heightFeetInput, 2)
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

    const parsedDuration = parseOptionalInt(durationInput, 1)
    if (parsedDuration === 'invalid') {
      setErrorMessage(
        'Usual period duration ek whole number (1 ya zyada) hona chahiye.',
      )
      setErrorField('periodDuration')
      return
    }

    const parsedCycleLength = parseOptionalInt(cycleLengthInput, 1)
    if (parsedCycleLength === 'invalid') {
      setErrorMessage(
        'Usual cycle length ek whole number (1 ya zyada) hona chahiye.',
      )
      setErrorField('cycleLength')
      return
    }

    const persisted = onSavePreferences({
      displayName,
      height,
      weight,
      usualPeriodDurationDays: parsedDuration,
      usualCycleLengthDays: parsedCycleLength,
      regularity,
      onboardingCompleted: true,
      profilePromptDismissed: true,
      showOvulationEstimates,
    })

    setSaveOutcome(persisted ? 'persisted' : 'memory-only')
  }

  return (
    <Card className="relative overflow-hidden p-5 sm:p-7">
      <RibbonTape
        tone="pink"
        className="pointer-events-none absolute -top-1 right-10 hidden h-3.5 w-20 rotate-2 opacity-80 sm:block"
      />
      <div className="flex items-start gap-2.5">
        <LeafSprig className="mt-0.5 h-8 w-8 shrink-0" />
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
              Personal &amp; Cycle Details
            </h2>
            <HeartDoodle className="h-4 w-4 shrink-0" />
          </div>
          <p className="mt-1 text-sm text-ink-secondary">
            Your personal HerSpace profile — sab fields optional hain, jab chahe
            update ya blank kar sakti ho.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
        {/* Display name */}
        <div>
          <label
            htmlFor="profile-display-name"
            className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
          >
            Display Name / Nickname
          </label>
          <input
            id="profile-display-name"
            type="text"
            maxLength={MAX_DISPLAY_NAME_LENGTH}
            placeholder="Blank chhodne par Welcome back ♡ dikhega"
            value={displayNameInput}
            onChange={(event) => {
              setDisplayNameInput(event.target.value)
              clearFeedback()
            }}
            className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200"
          />
        </div>

        {/* Height & Weight */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor={
                  heightUnit === 'cm' ? 'profile-height-cm' : 'profile-height-ft'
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
                      clearFeedback()
                    }}
                    aria-pressed={heightUnit === unit}
                    className={`min-h-[32px] rounded-full px-3 py-1 font-medium transition ${
                      heightUnit === unit
                        ? 'bg-sage-700 text-surface shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {unit === 'cm' ? 'cm' : 'ft / in'}
                  </button>
                ))}
              </div>
            </div>

            {heightUnit === 'cm' ? (
              <input
                id="profile-height-cm"
                type="number"
                inputMode="decimal"
                step="0.1"
                min={50}
                max={300}
                placeholder="e.g., 162"
                value={heightCmInput}
                onChange={(event) => {
                  setHeightCmInput(event.target.value)
                  clearFeedback()
                }}
                aria-invalid={errorField === 'heightCm'}
                aria-describedby={
                  errorField === 'heightCm' ? 'profile-error' : undefined
                }
                className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
              />
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                <input
                  id="profile-height-ft"
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={9}
                  step={1}
                  placeholder="ft (e.g., 5)"
                  aria-label="Height feet"
                  value={heightFeetInput}
                  onChange={(event) => {
                    setHeightFeetInput(event.target.value)
                    clearFeedback()
                  }}
                  aria-invalid={errorField === 'heightFtIn'}
                  aria-describedby={
                    errorField === 'heightFtIn' ? 'profile-error' : undefined
                  }
                  className="min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
                />
                <input
                  id="profile-height-in"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={11.9}
                  step="0.5"
                  placeholder="in (e.g., 4)"
                  aria-label="Height inches"
                  value={heightInchesInput}
                  onChange={(event) => {
                    setHeightInchesInput(event.target.value)
                    clearFeedback()
                  }}
                  aria-invalid={errorField === 'heightFtIn'}
                  aria-describedby={
                    errorField === 'heightFtIn' ? 'profile-error' : undefined
                  }
                  className="min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-3.5 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
                />
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="profile-weight"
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
                      clearFeedback()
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
              id="profile-weight"
              type="number"
              inputMode="decimal"
              step="0.1"
              min={1}
              max={500}
              placeholder={weightUnit === 'kg' ? 'e.g., 55' : 'e.g., 121'}
              value={weightInput}
              onChange={(event) => {
                setWeightInput(event.target.value)
                clearFeedback()
              }}
              aria-invalid={errorField === 'weight'}
              aria-describedby={
                errorField === 'weight' ? 'profile-error' : undefined
              }
              className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
            />
          </div>
        </div>

        <p className="text-xs text-ink-muted">
          Height aur weight sirf tumhari personal profile mein saved hain — ye
          cycle ya ovulation calculations mein use nahi hote.
        </p>

        {/* Cycle setup preferences */}
        <div className="grid grid-cols-1 gap-4 border-t border-border-soft pt-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="profile-cycle-length"
              className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
            >
              Usual Cycle Length (days)
            </label>
            <input
              id="profile-cycle-length"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="e.g., 28"
              value={cycleLengthInput}
              onChange={(event) => {
                setCycleLengthInput(event.target.value)
                clearFeedback()
              }}
              aria-invalid={errorField === 'cycleLength'}
              aria-describedby={
                errorField === 'cycleLength' ? 'profile-error' : undefined
              }
              className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
            />
          </div>

          <div>
            <label
              htmlFor="profile-period-duration"
              className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
            >
              Usual Period Duration (days)
            </label>
            <input
              id="profile-period-duration"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="e.g., 5"
              value={durationInput}
              onChange={(event) => {
                setDurationInput(event.target.value)
                clearFeedback()
              }}
              aria-invalid={errorField === 'periodDuration'}
              aria-describedby={
                errorField === 'periodDuration' ? 'profile-error' : undefined
              }
              className="mt-2 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200 aria-[invalid=true]:border-blush-600"
            />
          </div>
        </div>

        <div>
          <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            Cycle Regularity
          </p>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {REGULARITY_OPTIONS.map((option) => {
              const isActive = regularity === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setRegularity(isActive ? null : option.value)
                    clearFeedback()
                  }}
                  aria-pressed={isActive}
                  className={`min-h-[54px] rounded-2xl border px-3.5 py-2.5 text-left transition ${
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

        {/* Toggle to show/hide estimated ovulation & fertile-window info */}
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border-soft bg-canvas p-4">
          <input
            type="checkbox"
            checked={showOvulationEstimates}
            onChange={(event) => {
              setShowOvulationEstimates(event.target.checked)
              clearFeedback()
            }}
            className="mt-1 h-4 w-4 rounded border-border-strong accent-plum-600"
          />
          <span className="space-y-0.5">
            <span className="block text-sm font-medium text-ink">
              Show estimated ovulation &amp; fertile window
            </span>
            <span className="block text-xs leading-relaxed text-ink-muted">
              Chaho toh Dashboard aur Calendar se ye rough calendar estimates
              hide kar sakti ho.
            </span>
          </span>
        </label>

        {errorMessage && (
          <p
            id="profile-error"
            role="alert"
            className="rounded-2xl border border-blush-300 bg-blush-50 px-4 py-2.5 text-xs font-medium text-blush-700"
          >
            {errorMessage}
          </p>
        )}

        {saveOutcome === 'persisted' && (
          <p
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-2xl border border-blush-200 bg-blush-50 px-4 py-2.5 text-xs font-medium text-blush-700"
          >
            <CheckIcon className="h-4 w-4 shrink-0" />
            <span>Profile saved in this browser ♡</span>
          </p>
        )}

        {saveOutcome === 'memory-only' && (
          <p
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-lavender-300 bg-lavender-50 px-4 py-2.5 text-xs font-medium text-plum-700"
          >
            <InfoIcon className="h-4 w-4 shrink-0" />
            <span>
              Profile sirf memory mein update hua hai — browser storage
              unavailable hone ki wajah se refresh par hat sakta hai.
            </span>
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[46px] w-full rounded-full bg-burgundy-700 px-6 py-3 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 sm:w-auto"
          >
            Save Profile
          </button>
        </div>
      </form>
    </Card>
  )
}
