import { useRef, useState } from 'react'
import { useInlineConfirmFocus } from '../../hooks/useDialogFocus'
import type { AuthSession, SyncState } from '../../types/auth'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { CheckIcon, InfoIcon } from '../ui/Icons'

type AccountPrivacyCardProps = {
  isCloudConfigured: boolean
  session: AuthSession | null
  syncState: SyncState
  onOpenAuth: () => void
  onSyncNow: () => void
  onSignOut: () => void
  onSignOutAllDevices?: () => void
  onOpenWelcomeTour: () => void
  onRestartOnboarding?: () => void
  onOpenAskAI: () => void
  onOpenFaqs?: () => void
  onOpenSettings?: () => void
  onDeleteAccount: () => Promise<{ ok: true } | { ok: false; message: string }>
}

const SYNC_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
})

export function AccountPrivacyCard({
  isCloudConfigured,
  session,
  syncState,
  onOpenAuth,
  onSyncNow,
  onSignOut,
  onSignOutAllDevices,
  onOpenWelcomeTour,
  onRestartOnboarding,
  onOpenAskAI,
  onOpenFaqs,
  onOpenSettings,
  onDeleteAccount,
}: AccountPrivacyCardProps) {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [confirmInput, setConfirmInput] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteFeedback, setDeleteFeedback] = useState<string | null>(null)
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null)

  useInlineConfirmFocus({
    isOpen: isConfirmingDelete,
    focusRef: cancelDeleteRef,
    onCancel: () => {
      setIsConfirmingDelete(false)
      setConfirmInput('')
    },
  })

  async function handleConfirmDeleteAccount() {
    if (confirmInput.trim().toUpperCase() !== 'DELETE' || isDeleting) return
    setIsDeleting(true)
    setDeleteFeedback(null)
    const result = await onDeleteAccount()
    setIsDeleting(false)
    if (!result.ok) {
      setDeleteFeedback(result.message)
      return
    }
    setIsConfirmingDelete(false)
    setConfirmInput('')
  }

  return (
    <div className="space-y-6">
      {/* Account & Cloud Sync status */}
      <Card className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
              Account &amp; Sync
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Access your HerSpace records safely across devices with an
              optional cloud account.
            </p>
          </div>
          <Badge
            variant={
              session
                ? syncState.status === 'error'
                  ? 'blush'
                  : 'lavender'
                : 'neutral'
            }
          >
            {session
              ? syncState.status === 'syncing'
                ? 'Syncing…'
                : syncState.status === 'error'
                  ? 'Sync issue'
                  : 'Cloud synced'
              : 'Device-only mode'}
          </Badge>
        </div>

        {session ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-sage-200 bg-sage-50/75 p-4 text-xs leading-relaxed text-ink-secondary">
              <p className="font-semibold text-sage-800">
                Signed in as {session.user.email ?? 'your account'}
              </p>
              {syncState.status === 'idle' && syncState.lastSyncedAt && (
                <p className="mt-1 flex items-center gap-1.5 text-ink-muted">
                  <CheckIcon className="h-3.5 w-3.5 text-sage-700" />
                  <span>
                    Last synced at{' '}
                    {SYNC_TIME_FORMATTER.format(
                      new Date(syncState.lastSyncedAt),
                    )}
                  </span>
                </p>
              )}
              {syncState.status === 'error' && (
                <p className="mt-1.5 text-burgundy-700">{syncState.message}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onSyncNow}
                disabled={syncState.status === 'syncing'}
                className="min-h-[42px] rounded-full bg-sage-700 px-5 py-2 text-sm font-semibold text-surface transition hover:bg-sage-800 disabled:opacity-50"
              >
                {syncState.status === 'syncing' ? 'Syncing…' : 'Sync now'}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[42px] rounded-full border border-border-strong bg-surface px-5 py-2 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Sign out
              </button>
              {onSignOutAllDevices && (
                <button
                  type="button"
                  onClick={onSignOutAllDevices}
                  className="min-h-[42px] rounded-full border border-border-soft bg-canvas px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
                >
                  Sign out everywhere
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2.5 rounded-2xl border border-border-soft bg-canvas p-4 text-xs leading-relaxed text-ink-secondary">
              <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-burgundy-700" />
              <p>
                {isCloudConfigured
                  ? 'You’re currently tracking privately on this device. Sign in or create an account to sync across devices.'
                  : 'Cloud accounts aren’t connected yet (no Supabase credentials configured). Your data stays privately inside this browser until you connect cloud sync.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] rounded-full bg-burgundy-700 px-5 py-2.5 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
            >
              Sign in or create account
            </button>
          </div>
        )}
      </Card>

      {/* Dedicated Privacy & Data hub */}
      <Card className="p-5 sm:p-7">
        <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
          Privacy &amp; Data
        </h2>
        <ul className="mt-3.5 space-y-2 text-xs leading-relaxed text-ink-secondary">
          <li>
            <strong className="text-ink">What we collect:</strong> Only the
            periods, daily check-ins, optional journal notes, and profile
            preferences you choose to enter.
          </li>
          <li>
            <strong className="text-ink">Where it lives:</strong> Stored locally
            in this browser (unencrypted plain text), and synced to your private
            Supabase account with Row-Level Security when signed in. Personal
            journal notes stay strictly on this device.
          </li>
          <li>
            <strong className="text-ink">Ask AI permissions:</strong> All three
            context permissions start OFF. Revoke or adjust them anytime inside
            Ask AI.
          </li>
          <li>
            <strong className="text-ink">Your backups &amp; controls:</strong>{' '}
            Download my backup, Restore my backup, Clear cycle data, or Clear
            all my data under Settings.
          </li>
        </ul>

        <div className="mt-5 flex flex-wrap gap-2.5">
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[40px] rounded-full bg-sage-700 px-4 py-2 text-xs font-semibold text-surface transition hover:bg-sage-800"
            >
              Backups &amp; clear data
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAskAI}
            className="min-h-[40px] rounded-full border border-dusty-200 bg-dusty-50 px-4 py-2 text-xs font-semibold text-burgundy-700 transition hover:bg-dusty-100"
          >
            Manage AI permissions
          </button>
          <button
            type="button"
            onClick={onOpenWelcomeTour}
            className="min-h-[40px] rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
          >
            Take the welcome tour
          </button>
          {onRestartOnboarding && (
            <button
              type="button"
              onClick={onRestartOnboarding}
              className="min-h-[40px] rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:border-sage-300 hover:bg-sage-50 hover:text-sage-800"
            >
              Edit setup answers
            </button>
          )}
          {onOpenFaqs && (
            <button
              type="button"
              onClick={onOpenFaqs}
              className="min-h-[40px] rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:border-sage-300 hover:bg-sage-50 hover:text-sage-800"
            >
              Browse FAQs
            </button>
          )}
        </div>
      </Card>

      {/* Account deletion (cloud accounts only) */}
      {session && (
        <Card className="border-dusty-300 p-5 sm:p-7">
          <h2 className="font-serif text-xl font-medium text-burgundy-700">
            Delete Account &amp; Cloud Data
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Permanently deletes your HerSpace account and all synced periods,
            daily logs, profile preferences, and Ask AI permission settings from
            the server, and clears all saved HerSpace data and local Ask AI chat
            history from this browser. This cannot be undone.
          </p>

          {deleteFeedback && (
            <p
              role="alert"
              className="mt-3 rounded-2xl border border-dusty-300 bg-dusty-50 px-3.5 py-2.5 text-xs text-burgundy-700"
            >
              {deleteFeedback}
            </p>
          )}

          {isConfirmingDelete ? (
            <div
              role="alertdialog"
              aria-labelledby="delete-account-title"
              className="mt-4 space-y-3 rounded-2xl border border-dusty-300 bg-dusty-50/80 p-4"
            >
              <p
                id="delete-account-title"
                className="text-sm font-semibold text-burgundy-700"
              >
                Type DELETE to permanently remove your account
              </p>
              <label htmlFor="delete-account-confirm-input" className="sr-only">
                Type DELETE to confirm account deletion
              </label>
              <input
                id="delete-account-confirm-input"
                type="text"
                value={confirmInput}
                onChange={(event) => setConfirmInput(event.target.value)}
                placeholder="Type DELETE"
                className="min-h-[42px] w-full max-w-xs rounded-2xl border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink"
              />
              <div className="flex flex-wrap gap-2.5">
                <button
                  ref={cancelDeleteRef}
                  type="button"
                  onClick={() => {
                    setIsConfirmingDelete(false)
                    setConfirmInput('')
                  }}
                  className="min-h-[40px] rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    confirmInput.trim().toUpperCase() !== 'DELETE' || isDeleting
                  }
                  onClick={() => void handleConfirmDeleteAccount()}
                  className="min-h-[40px] rounded-full bg-burgundy-700 px-5 py-2 text-xs font-semibold text-surface transition hover:bg-burgundy-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isDeleting ? 'Deleting…' : 'Permanently delete account'}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDeleteFeedback(null)
                setIsConfirmingDelete(true)
              }}
              className="mt-4 min-h-[42px] rounded-full border border-dusty-300 bg-dusty-50 px-5 py-2 text-xs font-semibold text-burgundy-700 transition hover:bg-dusty-100"
            >
              Delete my account
            </button>
          )}
        </Card>
      )}
    </div>
  )
}
