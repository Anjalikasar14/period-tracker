import { compareDateStrings, isValidDateString } from '@period-tracker/shared'
import { useState } from 'react'
import type {
  OnboardingGoal,
  OnboardingNotificationPermission,
} from '../../lib/onboardingStorage'
import type { DateString } from '../../types/tracker'
import { Badge } from '../ui/Badge'
import {
  BotanicalCorner,
  RibbonTape,
  SparkleDoodle,
  WhiteBlossom,
} from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { CheckIcon, InfoIcon } from '../ui/Icons'

export type OnboardingCompletionPayload = {
  goals: OnboardingGoal[]
  /** Set ONLY when user voluntarily picks a valid date (never defaulted). */
  lastPeriodStartDate: DateString | null
  lastPeriodUnknown: boolean
  /** Set ONLY when user voluntarily picks/enters a cycle length (never defaulted). */
  cycleLengthDays: number | null
  cycleLengthUnsure: boolean
  /** `null` when skipped/unanswered. */
  dailyRemindersOptIn: boolean | null
  reminderNotificationPermission: OnboardingNotificationPermission | null
}

type OnboardingFlowProps = {
  todayDate: DateString
  displayName?: string | null
  hasExistingPeriodRecords?: boolean
  onComplete: (payload: OnboardingCompletionPayload) => void
  onSkipAll: () => void
}

const TOTAL_STEPS = 4

const GOAL_OPTIONS: {
  id: OnboardingGoal
  label: string
  description: string
}[] = [
  {
    id: 'track_cycle',
    label: 'Track my cycle',
    description: 'Log period dates calmly on one clean calendar.',
  },
  {
    id: 'understand_patterns',
    label: 'Understand my cycle patterns',
    description: 'See cycle lengths and gentle trend summaries over time.',
  },
  {
    id: 'track_mood_symptoms',
    label: 'Track mood and symptoms',
    description: 'Check in with daily flow, feelings, and physical cues.',
  },
  {
    id: 'learn_health',
    label: 'Learn about menstrual health',
    description: 'Browse clear, judgment-free guides and FAQs.',
  },
  {
    id: 'use_ask_ai',
    label: 'Use Ask AI',
    description: 'Get educational answers with opt-in privacy controls.',
  },
]

const QUICK_CYCLE_LENGTHS = [24, 26, 28, 30, 32, 35]

function getCurrentNotificationPermission(): OnboardingNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  return window.Notification.permission
}

export function OnboardingFlow({
  todayDate,
  displayName = null,
  hasExistingPeriodRecords = false,
  onComplete,
  onSkipAll,
}: OnboardingFlowProps) {
  const [step, setStep] = useState(1)
  const [goals, setGoals] = useState<OnboardingGoal[]>([])
  const [lastPeriodInput, setLastPeriodInput] = useState('')
  const [lastPeriodUnknown, setLastPeriodUnknown] = useState(false)
  const [cycleLengthInput, setCycleLengthInput] = useState('')
  const [cycleLengthUnsure, setCycleLengthUnsure] = useState(false)
  const [dailyRemindersOptIn, setDailyRemindersOptIn] = useState<boolean | null>(
    null,
  )
  const [notificationPermission, setNotificationPermission] =
    useState<OnboardingNotificationPermission | null>(null)
  const [stepError, setStepError] = useState<string | null>(null)
  const [isRequestingPermission, setIsRequestingPermission] = useState(false)

  function toggleGoal(id: OnboardingGoal) {
    setGoals((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
    setStepError(null)
  }

  function finishWithCurrentAnswers() {
    let parsedCycleLength: number | null = null
    if (!cycleLengthUnsure && cycleLengthInput.trim() !== '') {
      const n = Number(cycleLengthInput.trim())
      if (Number.isInteger(n) && n >= 15 && n <= 60) {
        parsedCycleLength = n
      }
    }

    let validLastPeriod: DateString | null = null
    if (
      !lastPeriodUnknown &&
      lastPeriodInput.trim() !== '' &&
      isValidDateString(lastPeriodInput.trim()) &&
      compareDateStrings(lastPeriodInput.trim(), todayDate) <= 0
    ) {
      validLastPeriod = lastPeriodInput.trim()
    }

    onComplete({
      goals,
      lastPeriodStartDate: validLastPeriod,
      lastPeriodUnknown,
      cycleLengthDays: parsedCycleLength,
      cycleLengthUnsure,
      dailyRemindersOptIn,
      reminderNotificationPermission: notificationPermission,
    })
  }

  function handleContinue() {
    setStepError(null)

    if (step === 2 && !lastPeriodUnknown && lastPeriodInput.trim() !== '') {
      const candidate = lastPeriodInput.trim()
      if (!isValidDateString(candidate)) {
        setStepError('Please choose a valid date or tap "I don’t remember".')
        return
      }
      if (compareDateStrings(candidate, todayDate) > 0) {
        setStepError(
          `Future dates cannot be selected (${todayDate} or earlier).`,
        )
        return
      }
    }

    if (step === 3 && !cycleLengthUnsure && cycleLengthInput.trim() !== '') {
      const raw = cycleLengthInput.trim()
      if (!/^\d+$/.test(raw)) {
        setStepError('Enter a whole number of days (15–60), or pick "I’m not sure".')
        return
      }
      const num = Number(raw)
      if (!Number.isInteger(num) || num < 15 || num > 60) {
        setStepError('Cycle length should be between 15 and 60 days.')
        return
      }
    }

    if (step < TOTAL_STEPS) {
      setStep((current) => current + 1)
    } else {
      finishWithCurrentAnswers()
    }
  }

  function handleSkipStep() {
    setStepError(null)
    if (step === 2) {
      setLastPeriodInput('')
      setLastPeriodUnknown(false)
    } else if (step === 3) {
      setCycleLengthInput('')
      setCycleLengthUnsure(false)
    } else if (step === 4) {
      setDailyRemindersOptIn(null)
      setNotificationPermission(null)
      onComplete({
        goals,
        lastPeriodStartDate:
          !lastPeriodUnknown &&
          lastPeriodInput.trim() !== '' &&
          isValidDateString(lastPeriodInput.trim()) &&
          compareDateStrings(lastPeriodInput.trim(), todayDate) <= 0
            ? lastPeriodInput.trim()
            : null,
        lastPeriodUnknown,
        cycleLengthDays:
          !cycleLengthUnsure &&
          /^\d+$/.test(cycleLengthInput.trim()) &&
          Number(cycleLengthInput.trim()) >= 15 &&
          Number(cycleLengthInput.trim()) <= 60
            ? Number(cycleLengthInput.trim())
            : null,
        cycleLengthUnsure,
        dailyRemindersOptIn: null,
        reminderNotificationPermission: null,
      })
      return
    }

    if (step < TOTAL_STEPS) {
      setStep((current) => current + 1)
    }
  }

  function handleBack() {
    setStepError(null)
    if (step > 1) {
      setStep((current) => current - 1)
    }
  }

  async function handleEnableNotifications() {
    const current = getCurrentNotificationPermission()
    if (current === 'unsupported') {
      setNotificationPermission('unsupported')
      return
    }
    if (current === 'granted' || current === 'denied') {
      setNotificationPermission(current)
      return
    }

    setIsRequestingPermission(true)
    try {
      const result = await window.Notification.requestPermission()
      setNotificationPermission(result)
    } catch {
      setNotificationPermission('default')
    } finally {
      setIsRequestingPermission(false)
    }
  }

  const progressPercent = Math.round((step / TOTAL_STEPS) * 100)
  const greetingName = displayName?.trim()
    ? `, ${displayName.trim()}`
    : ''

  return (
    <div className="mx-auto flex min-h-svh max-w-xl flex-col justify-center px-4 py-8 sm:py-12">
      <Card className="relative overflow-hidden p-6 sm:p-8">
        <RibbonTape
          tone="sage"
          className="pointer-events-none absolute -top-1 left-10 hidden h-3.5 w-20 -rotate-2 opacity-85 sm:block"
        />
        <BotanicalCorner className="pointer-events-none absolute -top-1 right-0 h-20 w-24 opacity-50 sm:h-24 sm:w-28 sm:opacity-75" />

        {/* Header & skip-entire button */}
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-petal-pink/85 ring-1 ring-dusty-200">
              <WhiteBlossom className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-1">
                <p className="font-serif text-lg font-semibold text-burgundy-700">
                  HerSpace
                </p>
                <SparkleDoodle className="h-4 w-4" />
              </div>
              <p className="text-[11px] text-ink-muted">
                Optional setup{greetingName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkipAll}
            className="min-h-[36px] rounded-full px-3 text-xs font-medium text-ink-muted transition hover:bg-surface-muted hover:text-burgundy-700"
          >
            Skip onboarding
          </button>
        </div>

        {/* Simple progress indicator */}
        <div className="relative mt-6 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-medium text-ink-muted">
            <span>
              Step {step} of {TOTAL_STEPS}
            </span>
            <Badge variant="neutral">All questions optional</Badge>
          </div>
          <div
            role="progressbar"
            aria-label="Onboarding progress"
            aria-valuemin={1}
            aria-valuemax={TOTAL_STEPS}
            aria-valuenow={step}
            className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
          >
            <div
              className="h-full rounded-full bg-burgundy-700 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* One question per screen */}
        <div className="relative mt-6 min-h-[260px]">
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h1 className="font-serif text-2xl font-medium tracking-tight text-burgundy-700 sm:text-[26px]">
                  What would you like to use HerSpace for?
                </h1>
                <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
                  Pick as many as you like — or none at all. You can change your
                  preferences anytime in My Profile.
                </p>
              </div>

              <div className="space-y-2.5" role="group" aria-label="HerSpace goals">
                {GOAL_OPTIONS.map((option) => {
                  const selected = goals.includes(option.id)
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleGoal(option.id)}
                      className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                        selected
                          ? 'border-burgundy-700 bg-petal-pink/45'
                          : 'border-border-soft bg-canvas hover:border-border-strong hover:bg-surface-muted/60'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                          selected
                            ? 'border-burgundy-700 bg-burgundy-700 text-surface'
                            : 'border-border-strong bg-surface'
                        }`}
                      >
                        {selected && <CheckIcon className="h-3.5 w-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink">
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-muted">
                          {option.description}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h1 className="font-serif text-2xl font-medium tracking-tight text-burgundy-700 sm:text-[26px]">
                  When did your last period start?
                </h1>
                <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
                  Totally optional.{' '}
                  {hasExistingPeriodRecords
                    ? 'Your existing logged periods will never be overwritten.'
                    : 'Sharing this helps place a starting mark on your calendar — or skip and log it later.'}
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="onboarding-last-period"
                    className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
                  >
                    Last period start date
                  </label>
                  <input
                    id="onboarding-last-period"
                    type="date"
                    max={todayDate}
                    disabled={lastPeriodUnknown}
                    value={lastPeriodUnknown ? '' : lastPeriodInput}
                    onChange={(event) => {
                      setLastPeriodInput(event.target.value)
                      setLastPeriodUnknown(false)
                      setStepError(null)
                    }}
                    className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-burgundy-700 focus:ring-2 focus:ring-dusty-200 disabled:opacity-50"
                  />
                </div>

                <button
                  type="button"
                  aria-pressed={lastPeriodUnknown}
                  onClick={() => {
                    const next = !lastPeriodUnknown
                    setLastPeriodUnknown(next)
                    if (next) setLastPeriodInput('')
                    setStepError(null)
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-medium transition ${
                    lastPeriodUnknown
                      ? 'border-sage-600 bg-sage-50 text-sage-800'
                      : 'border-border-soft bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                  }`}
                >
                  {lastPeriodUnknown && <CheckIcon className="h-4 w-4" />}
                  <span>I don&apos;t remember</span>
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h1 className="font-serif text-2xl font-medium tracking-tight text-burgundy-700 sm:text-[26px]">
                  What is your usual cycle length?
                </h1>
                <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
                  Cycles vary naturally — leave this blank or tap &ldquo;I&apos;m
                  not sure&rdquo; and we won&apos;t guess a default value for
                  you.
                </p>
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label="Quick cycle length options">
                {QUICK_CYCLE_LENGTHS.map((days) => {
                  const selected =
                    !cycleLengthUnsure && cycleLengthInput === String(days)
                  return (
                    <button
                      key={days}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setCycleLengthUnsure(false)
                        setCycleLengthInput(selected ? '' : String(days))
                        setStepError(null)
                      }}
                      className={`min-h-[42px] rounded-full border px-4 py-2 text-sm font-medium transition ${
                        selected
                          ? 'border-burgundy-700 bg-burgundy-700 text-surface'
                          : 'border-border-strong bg-canvas text-ink-secondary hover:border-burgundy-700 hover:text-burgundy-700'
                      }`}
                    >
                      {days} days
                    </button>
                  )
                })}
              </div>

              <div>
                <label
                  htmlFor="onboarding-cycle-length"
                  className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
                >
                  Or enter days (15–60)
                </label>
                <input
                  id="onboarding-cycle-length"
                  type="number"
                  inputMode="numeric"
                  min={15}
                  max={60}
                  disabled={cycleLengthUnsure}
                  value={cycleLengthUnsure ? '' : cycleLengthInput}
                  onChange={(event) => {
                    setCycleLengthInput(event.target.value)
                    setCycleLengthUnsure(false)
                    setStepError(null)
                  }}
                  placeholder="Optional"
                  className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-burgundy-700 focus:ring-2 focus:ring-dusty-200 disabled:opacity-50"
                />
              </div>

              <button
                type="button"
                aria-pressed={cycleLengthUnsure}
                onClick={() => {
                  const next = !cycleLengthUnsure
                  setCycleLengthUnsure(next)
                  if (next) setCycleLengthInput('')
                  setStepError(null)
                }}
                className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-medium transition ${
                  cycleLengthUnsure
                    ? 'border-sage-600 bg-sage-50 text-sage-800'
                    : 'border-border-soft bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                }`}
              >
                {cycleLengthUnsure && <CheckIcon className="h-4 w-4" />}
                <span>I&apos;m not sure</span>
              </button>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h1 className="font-serif text-2xl font-medium tracking-tight text-burgundy-700 sm:text-[26px]">
                  Would you like daily check-in reminders?
                </h1>
                <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
                  We never request notification access automatically. You only
                  enable browser reminders if you choose to.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={dailyRemindersOptIn === true}
                  onClick={() => {
                    setDailyRemindersOptIn(true)
                    setNotificationPermission(getCurrentNotificationPermission())
                    setStepError(null)
                  }}
                  className={`min-h-[52px] rounded-2xl border px-4 py-3 text-sm font-medium transition ${
                    dailyRemindersOptIn === true
                      ? 'border-burgundy-700 bg-petal-pink/45 text-burgundy-700'
                      : 'border-border-soft bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                  }`}
                >
                  Yes, I&apos;d like reminders
                </button>
                <button
                  type="button"
                  aria-pressed={dailyRemindersOptIn === false}
                  onClick={() => {
                    setDailyRemindersOptIn(false)
                    setNotificationPermission(null)
                    setStepError(null)
                  }}
                  className={`min-h-[52px] rounded-2xl border px-4 py-3 text-sm font-medium transition ${
                    dailyRemindersOptIn === false
                      ? 'border-sage-600 bg-sage-50 text-sage-800'
                      : 'border-border-soft bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink'
                  }`}
                >
                  No thanks
                </button>
              </div>

              {dailyRemindersOptIn === true && (
                <div className="space-y-2.5 rounded-2xl border border-sage-200 bg-sage-50/75 p-4 text-xs leading-relaxed text-sage-800">
                  {notificationPermission === 'granted' ? (
                    <p className="flex items-center gap-2 font-medium">
                      <CheckIcon className="h-4 w-4 shrink-0" />
                      <span>
                        Browser notifications are enabled for this device.
                      </span>
                    </p>
                  ) : notificationPermission === 'denied' ? (
                    <p>
                      Notifications are currently blocked in your browser
                      settings. Your preference is saved — you can allow them
                      anytime in browser site settings.
                    </p>
                  ) : notificationPermission === 'unsupported' ? (
                    <p>
                      This browser doesn&apos;t support web notifications right
                      now. Your preference is still saved.
                    </p>
                  ) : (
                    <>
                      <p>
                        Tap below if you&apos;d like to allow browser
                        notification permission now.
                      </p>
                      <button
                        type="button"
                        disabled={isRequestingPermission}
                        onClick={() => void handleEnableNotifications()}
                        className="min-h-[40px] rounded-full bg-sage-700 px-4 py-2 text-xs font-semibold text-surface transition hover:bg-sage-800 disabled:opacity-50"
                      >
                        {isRequestingPermission
                          ? 'Requesting…'
                          : 'Enable browser notifications'}
                      </button>
                    </>
                  )}
                </div>
              )}

              <div className="flex items-start gap-2 rounded-2xl border border-border-soft bg-canvas/85 p-3.5 text-[11px] leading-relaxed text-ink-muted">
                <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-burgundy-700" />
                <p>
                  Your onboarding answers are saved privately on this device,
                  never overwritten onto existing periods, and{' '}
                  <strong className="text-ink-secondary">
                    never shared with Ask AI
                  </strong>{' '}
                  automatically — all AI data-sharing permissions stay OFF by
                  default.
                </p>
              </div>
            </div>
          )}

          {stepError && (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-2xl border border-dusty-300 bg-dusty-50 px-3.5 py-2.5 text-xs font-medium text-burgundy-700"
            >
              <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{stepError}</span>
            </p>
          )}
        </div>

        {/* Navigation footer with visible Skip for now on EVERY step */}
        <div className="relative mt-6 flex flex-col-reverse gap-2.5 border-t border-border-soft pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={handleBack}
                className="min-h-[42px] rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={handleSkipStep}
              className="min-h-[42px] rounded-full px-3.5 py-2 text-xs font-medium text-ink-muted transition hover:bg-surface-muted hover:text-burgundy-700"
            >
              Skip for now
            </button>
          </div>

          <button
            type="button"
            onClick={handleContinue}
            className="min-h-[44px] w-full rounded-full bg-burgundy-700 px-6 py-2.5 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 sm:w-auto"
          >
            {step === TOTAL_STEPS ? 'Finish & open Dashboard' : 'Continue'}
          </button>
        </div>
      </Card>
    </div>
  )
}
