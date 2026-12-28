import { useRef, useState } from 'react'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import type { CompanionPermissions } from '../../types/companion'
import { RibbonTape, WhiteBlossom } from '../ui/Botanicals'
import { CloseIcon } from '../ui/Icons'

type AskAIConsentModalProps = {
  isOpen: boolean
  initialPermissions: CompanionPermissions
  onContinue: (selectedPermissions: CompanionPermissions) => void
  onDismiss: () => void
}

const CONSENT_OPTIONS: {
  key: keyof CompanionPermissions
  title: string
  bullets: string[]
}[] = [
  {
    key: 'allowPeriodHistory',
    title: 'Period history & cycle summary',
    bullets: [
      'Period dates',
      'Cycle lengths',
      'Cycle summaries and predictions',
    ],
  },
  {
    key: 'allowDailyLogs',
    title: 'Daily logs',
    bullets: ['Recent flow entries', 'Mood entries', 'Symptom entries'],
  },
  {
    key: 'allowProfile',
    title: 'Profile & cycle preferences',
    bullets: ['Personal profile information', 'Cycle preferences'],
  },
]

export function AskAIConsentModal({
  isOpen,
  initialPermissions,
  onContinue,
  onDismiss,
}: AskAIConsentModalProps) {
  const [draftPermissions, setDraftPermissions] =
    useState<CompanionPermissions>(initialPermissions)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useDialogFocus({
    isOpen,
    containerRef,
    onClose: onDismiss,
  })

  if (!isOpen) return null

  const selectedCount = [
    draftPermissions.allowPeriodHistory,
    draftPermissions.allowDailyLogs,
    draftPermissions.allowProfile,
  ].filter(Boolean).length

  function toggle(key: keyof CompanionPermissions) {
    setDraftPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        onClick={onDismiss}
        className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]"
      />

      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ask-ai-consent-title"
        aria-describedby="ask-ai-consent-desc"
        tabIndex={-1}
        className="relative z-10 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[28px] border border-border-soft bg-surface p-6 shadow-modal sm:p-7"
      >
        <RibbonTape
          tone="pink"
          className="pointer-events-none absolute -top-1 left-10 hidden h-3.5 w-20 -rotate-2 opacity-85 sm:block"
        />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-petal-pink/80 ring-1 ring-dusty-200">
              <WhiteBlossom className="h-6 w-6" />
            </div>
            <div>
              <h2
                id="ask-ai-consent-title"
                className="font-serif text-xl font-medium tracking-tight text-burgundy-700 sm:text-2xl"
              >
                A little privacy check ♡
              </h2>
              <p
                id="ask-ai-consent-desc"
                className="mt-0.5 text-xs text-ink-secondary sm:text-sm"
              >
                You&apos;re in control of what Ask AI can access.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-dialog-initial-focus
            onClick={onDismiss}
            aria-label="Close privacy check"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Live selection counter */}
        <div className="mt-5 flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            Choose what to share
          </p>
          <span
            role="status"
            aria-live="polite"
            className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold ${
              selectedCount > 0
                ? 'border-sage-200 bg-sage-100 text-sage-800'
                : 'border-border-soft bg-surface-muted text-ink-secondary'
            }`}
          >
            {selectedCount}/3 selected
          </span>
        </div>

        {/* Three individually selectable permission checkboxes */}
        <div className="mt-3 space-y-2.5">
          {CONSENT_OPTIONS.map((option) => {
            const checked = draftPermissions[option.key]
            return (
              <label
                key={option.key}
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${
                  checked
                    ? 'border-sage-300 bg-sage-50/85'
                    : 'border-border-soft bg-canvas/80 hover:border-border-strong'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(option.key)}
                  className="mt-1 h-4 w-4 shrink-0 rounded border-border-strong accent-sage-700"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">
                    {option.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">
                    {option.bullets.join(' · ')}.
                  </span>
                </span>
              </label>
            )
          })}
        </div>

        {/* Clear privacy explanation */}
        <div className="mt-4 rounded-2xl border border-dusty-200 bg-dusty-50/75 px-4 py-3 text-xs leading-relaxed text-ink-secondary">
          <p className="font-medium text-burgundy-700">
            Your data, your choice. You can use Ask AI for general questions
            without enabling personal data sharing.
          </p>
          <p className="mt-1 text-ink-muted">
            You can change or revoke these permissions anytime inside Ask AI.
          </p>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[44px] rounded-full border border-border-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={() => onContinue(draftPermissions)}
            className="min-h-[44px] rounded-full bg-burgundy-700 px-6 py-2.5 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
          >
            Continue to Ask AI ♡
          </button>
        </div>
      </div>
    </div>
  )
}
