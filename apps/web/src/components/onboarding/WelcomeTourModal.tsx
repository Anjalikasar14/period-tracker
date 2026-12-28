import { useRef, useState } from 'react'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import {
  DaisySprig,
  FloralCluster,
  HeartDoodle,
  LeafSprig,
  SparkleDoodle,
  WhiteBlossom,
} from '../ui/Botanicals'
import { CloseIcon } from '../ui/Icons'

type WelcomeTourModalProps = {
  isOpen: boolean
  onFinish: () => void
  onSkip: () => void
}

const TOUR_STEPS = [
  {
    id: 'welcome',
    badge: 'Welcome',
    title: 'Welcome to HerSpace ♡',
    body: 'Your cycle, your space, your pace. HerSpace is a calm, private wellness journal designed to help you notice your own patterns without pressure or medical clutter.',
    art: 'floral' as const,
  },
  {
    id: 'logging',
    badge: 'Step 1',
    title: 'Simple period logging',
    body: 'Tap "Log Period" next to the calendar to tick or untick period dates directly. HerSpace asks you to confirm before changing or removing any saved period.',
    art: 'blossom' as const,
  },
  {
    id: 'predictions',
    badge: 'Step 2',
    title: 'Honest cycle estimates',
    body: 'Forecasts and optional ovulation windows are calculated from your own logged history (never fabricated). They’re informational guides only — not contraception or medical advice.',
    art: 'daisy' as const,
  },
  {
    id: 'daily',
    badge: 'Step 3',
    title: 'Daily flow, mood & symptoms',
    body: 'Pick any date on the calendar to log flow (including explicit "No bleeding"), mood, and symptoms. Unlogged days stay blank and are never assumed.',
    art: 'leaf' as const,
  },
  {
    id: 'ask-ai',
    badge: 'Step 4',
    title: 'Ask AI, on your terms',
    body: 'Tap the bottom-right "Ask AI" button anytime for gentle cycle education & wellness answers. All 3 personal data sharing permissions stay OFF unless you turn them ON.',
    art: 'sparkle' as const,
  },
  {
    id: 'privacy',
    badge: 'Step 5',
    title: 'Your data stays yours',
    body: 'Track privately in your browser, download a personal backup copy anytime, or connect an account to sync securely with Row-Level Security. Delete your data whenever you want.',
    art: 'heart' as const,
  },
]

function TourArtwork({
  kind,
}: {
  kind: (typeof TOUR_STEPS)[number]['art']
}) {
  switch (kind) {
    case 'floral':
      return <FloralCluster className="h-20 w-24" />
    case 'blossom':
      return <WhiteBlossom className="h-14 w-14" />
    case 'daisy':
      return <DaisySprig className="h-16 w-16" />
    case 'leaf':
      return <LeafSprig className="h-14 w-14" />
    case 'sparkle':
      return <SparkleDoodle className="h-12 w-12" />
    case 'heart':
      return <HeartDoodle className="h-12 w-12" />
  }
}

export function WelcomeTourModal({
  isOpen,
  onFinish,
  onSkip,
}: WelcomeTourModalProps) {
  const [stepIndex, setStepIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useDialogFocus({
    isOpen,
    containerRef,
    onClose: onSkip,
  })

  if (!isOpen) return null

  const step = TOUR_STEPS[stepIndex]
  const isLast = stepIndex === TOUR_STEPS.length - 1

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        onClick={onSkip}
        className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]"
      />

      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-tour-title"
        tabIndex={-1}
        className="relative z-10 w-full max-w-md rounded-[28px] border border-border-soft bg-surface p-6 shadow-modal sm:p-7"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex rounded-full border border-sage-200 bg-sage-100 px-3 py-1 text-[11px] font-medium text-sage-800">
            {step.badge} · {stepIndex + 1}/{TOUR_STEPS.length}
          </span>
          <button
            type="button"
            data-dialog-initial-focus
            onClick={onSkip}
            aria-label="Skip welcome tour"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center text-center">
          <div className="flex h-24 w-28 items-center justify-center rounded-full border border-dashed border-sage-300 bg-dusty-50/75">
            <TourArtwork kind={step.art} />
          </div>

          <h2
            id="welcome-tour-title"
            className="mt-4 font-serif text-2xl font-medium tracking-tight text-burgundy-700"
          >
            {step.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            {step.body}
          </p>
        </div>

        {/* Step dots */}
        <div
          className="mt-5 flex items-center justify-center gap-1.5"
          aria-hidden="true"
        >
          {TOUR_STEPS.map((item, index) => (
            <span
              key={item.id}
              className={`h-1.5 rounded-full transition-all ${
                index === stepIndex
                  ? 'w-6 bg-burgundy-700'
                  : 'w-1.5 bg-dusty-200'
              }`}
            />
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={
              stepIndex === 0
                ? onSkip
                : () => setStepIndex((prev) => Math.max(0, prev - 1))
            }
            className="min-h-[42px] rounded-full border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
          >
            {stepIndex === 0 ? 'Skip for now' : 'Back'}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isLast) {
                onFinish()
              } else {
                setStepIndex((prev) =>
                  Math.min(TOUR_STEPS.length - 1, prev + 1),
                )
              }
            }}
            className="min-h-[42px] rounded-full bg-burgundy-700 px-6 py-2 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
          >
            {isLast ? 'Start exploring ♡' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}
