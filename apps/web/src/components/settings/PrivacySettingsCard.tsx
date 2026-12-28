import { useRef, useState } from 'react'
import { useInlineConfirmFocus } from '../../hooks/useDialogFocus'
import { TRACKER_STORAGE_SCHEMA_VERSION } from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { CheckIcon, InfoIcon } from '../ui/Icons'

type PrivacySettingsCardProps = {
  periodCount: number
  symptomLogCount: number
  companionMessageCount: number
  isSignedIn: boolean
  onClearCycleData: () => Promise<{ ok: true; message?: string } | { ok: false; message: string }>
  onClearAllData: () => Promise<{ ok: true; message?: string } | { ok: false; message: string }>
}

export function PrivacySettingsCard({
  periodCount,
  symptomLogCount,
  companionMessageCount,
  isSignedIn,
  onClearCycleData,
  onClearAllData,
}: PrivacySettingsCardProps) {
  const [confirmMode, setConfirmMode] = useState<'none' | 'cycle' | 'all'>('none')
  const [isWorking, setIsWorking] = useState(false)
  const cancelCycleRef = useRef<HTMLButtonElement | null>(null)
  const cancelAllRef = useRef<HTMLButtonElement | null>(null)

  useInlineConfirmFocus({
    isOpen: confirmMode === 'cycle',
    focusRef: cancelCycleRef,
    onCancel: () => setConfirmMode('none'),
  })
  useInlineConfirmFocus({
    isOpen: confirmMode === 'all',
    focusRef: cancelAllRef,
    onCancel: () => setConfirmMode('none'),
  })

  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error'
    text: string
  } | null>(null)

  const hasCycleData = periodCount > 0 || symptomLogCount > 0

  async function handleConfirmClearCycle() {
    if (isWorking) return
    setIsWorking(true)
    const result = await onClearCycleData()
    setIsWorking(false)
    setConfirmMode('none')

    if (result.ok) {
      setStatusMessage({
        kind: 'success',
        text:
          result.message ??
          'Cycle data cleared — your period history and daily check-ins were removed. Your profile, preferences, and Ask AI conversations are safe.',
      })
    } else {
      setStatusMessage({ kind: 'error', text: result.message })
    }
  }

  async function handleConfirmClearAll() {
    if (isWorking) return
    setIsWorking(true)
    const result = await onClearAllData()
    setIsWorking(false)
    setConfirmMode('none')

    if (result.ok) {
      setStatusMessage({
        kind: 'success',
        text:
          result.message ??
          'All your data has been permanently cleared — profile, periods, daily check-ins, and all Ask AI conversations and permissions.',
      })
    } else {
      setStatusMessage({ kind: 'error', text: result.message })
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
              Privacy &amp; Local Storage
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Tumhara data kaise aur kaha store hota hai — clear and honest.
            </p>
          </div>
          <Badge variant="lavender">
            Schema v{TRACKER_STORAGE_SCHEMA_VERSION}
          </Badge>
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-lavender-200 bg-lavender-50/80 p-4 text-sm leading-relaxed text-ink-secondary">
          <InfoIcon className="mt-0.5 h-5 w-5 shrink-0 text-plum-600" />
          <div className="space-y-2">
            <p className="font-semibold text-ink">
              Browser-local storage is NOT encrypted
            </p>
            <p className="text-xs leading-relaxed">
              Display name, height, weight, period records, daily check-ins,
              cycle preferences, aur Ask AI chat history is browser ke{' '}
              <code className="font-mono">localStorage</code> mein plain text
              ke roop mein saved hain. Koi bhi jiske paas is browser profile ya
              origin scripts ka access ho, woh inhe padh sakta hai.
            </p>
            <p className="text-xs leading-relaxed">
              <strong>Storage scope:</strong>{' '}
              {isSignedIn
                ? 'Period history, daily check-ins, profile preferences, and Ask AI permission flags sync to your private Supabase account. Ask AI conversation transcripts stay in this browser only.'
                : 'Without a signed-in cloud account, everything stays only in this browser — no external server, analytics script, or console logging.'}
            </p>
            <p className="text-xs leading-relaxed">
              <strong>Clearing browser data or switching devices:</strong> Agar
              browser site data clear karo, incognito band karo, ya doosra
              browser/phone use karo, toh local-only data waha nahi dikhega.
              Safe backup ke liye upar se apna backup copy download kar sakti ho.
            </p>
            <p className="text-xs leading-relaxed">
              <strong>External font requests:</strong> Typography ke liye{' '}
              <em>Fraunces</em> aur <em>Plus Jakarta Sans</em> Google Fonts (
              <code className="font-mono">fonts.googleapis.com</code> /{' '}
              <code className="font-mono">fonts.gstatic.com</code>) se load
              hote hain. Ye sirf standard font requests hain — inme tumhara
              koi bhi health ya personal data include nahi hota.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-border-soft bg-canvas p-4">
            <p className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
              Periods Logged
            </p>
            <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-ink">
              {periodCount}
            </p>
          </div>

          <div className="rounded-2xl border border-border-soft bg-canvas p-4">
            <p className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
              Daily Check-ins
            </p>
            <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-ink">
              {symptomLogCount}
            </p>
          </div>

          <div className="rounded-2xl border border-dusty-200/80 bg-dusty-50/60 p-4">
            <p className="text-[11px] font-medium tracking-wider text-burgundy-700 uppercase">
              Ask AI Messages
            </p>
            <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-burgundy-700">
              {companionMessageCount}
            </p>
          </div>
        </div>
      </Card>

      <Card className="border-dusty-200 p-5 sm:p-7">
        <h2 className="font-serif text-xl font-medium text-burgundy-700">
          Manage &amp; Clear Data
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Choose whether to remove only your cycle tracking records or clear
          everything stored by HerSpace.
        </p>

        {statusMessage && (
          <div
            role={statusMessage.kind === 'error' ? 'alert' : 'status'}
            className={`mt-4 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
              statusMessage.kind === 'success'
                ? 'border-sage-300 bg-sage-50 text-sage-800'
                : 'border-blush-400 bg-blush-100/70 text-blush-700'
            }`}
          >
            {statusMessage.kind === 'success' ? (
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" />
            ) : (
              <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-blush-700" />
            )}
            <p>{statusMessage.text}</p>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Option 1: Narrower action — Clear cycle data only */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border-soft bg-canvas/75 p-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Clear cycle data
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Removes your period history, cycle records, and daily flow,
                mood, and symptom logs{isSignedIn ? ' (on this device and synced cloud)' : ''}.
                Your profile, preferences, and <strong>Ask AI</strong> chat
                history will <strong>not</strong> be deleted.
              </p>
            </div>

            {confirmMode === 'cycle' ? (
              <div
                role="alertdialog"
                aria-labelledby="clear-cycle-confirm-title"
                className="space-y-3 rounded-xl border border-sage-300 bg-sage-50/90 p-3.5"
              >
                <p
                  id="clear-cycle-confirm-title"
                  className="text-xs font-semibold text-sage-800"
                >
                  Delete cycle data only?
                </p>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  This removes{' '}
                  <strong>
                    {periodCount} {periodCount === 1 ? 'period' : 'periods'}
                  </strong>{' '}
                  and{' '}
                  <strong>
                    {symptomLogCount} daily{' '}
                    {symptomLogCount === 1 ? 'check-in' : 'check-ins'}
                  </strong>
                  . Your profile and Ask AI conversations stay safe.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    ref={cancelCycleRef}
                    type="button"
                    onClick={() => setConfirmMode('none')}
                    className="min-h-[38px] rounded-full border border-border-strong bg-surface px-3.5 text-xs font-medium text-ink-secondary hover:bg-surface-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => void handleConfirmClearCycle()}
                    className="min-h-[38px] rounded-full bg-sage-700 px-4 text-xs font-semibold text-surface hover:bg-sage-800 disabled:opacity-50"
                  >
                    {isWorking ? 'Clearing…' : 'Clear cycle data'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={!hasCycleData}
                onClick={() => {
                  setStatusMessage(null)
                  setConfirmMode('cycle')
                }}
                className="min-h-[42px] w-full rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-semibold text-ink transition hover:border-sage-300 hover:bg-sage-50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:self-start"
              >
                Clear cycle data
              </button>
            )}
          </div>

          {/* Option 2: Complete reset — Clear all my data (includes Ask AI history) */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-dusty-300 bg-dusty-50/55 p-4">
            <div>
              <h3 className="text-sm font-semibold text-burgundy-700">
                Clear all my data
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Permanently deletes your profile, period history, daily
                check-ins, and <strong>all Ask AI chat history</strong> and
                saved permissions from this browser
                {isSignedIn ? ' and resets your synced cloud data' : ''}. This
                cannot be undone.
              </p>
            </div>

            {confirmMode === 'all' ? (
              <div
                role="alertdialog"
                aria-labelledby="clear-all-confirm-title"
                className="space-y-3 rounded-xl border border-dusty-300 bg-surface p-3.5"
              >
                <p
                  id="clear-all-confirm-title"
                  className="text-xs font-semibold text-burgundy-700"
                >
                  Permanently erase all your HerSpace data?
                </p>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  This removes your{' '}
                  <strong>profile &amp; preferences</strong>,{' '}
                  <strong>
                    {periodCount} {periodCount === 1 ? 'period' : 'periods'}
                  </strong>
                  ,{' '}
                  <strong>
                    {symptomLogCount} daily{' '}
                    {symptomLogCount === 1 ? 'check-in' : 'check-ins'}
                  </strong>
                  , and{' '}
                  <strong>
                    {companionMessageCount} Ask AI{' '}
                    {companionMessageCount === 1 ? 'message' : 'messages'}
                  </strong>{' '}
                  (plus saved AI permissions and onboarding state). This cannot
                  be undone.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    ref={cancelAllRef}
                    type="button"
                    onClick={() => setConfirmMode('none')}
                    className="min-h-[38px] rounded-full border border-border-strong bg-surface px-3.5 text-xs font-medium text-ink-secondary hover:bg-surface-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => void handleConfirmClearAll()}
                    className="min-h-[38px] rounded-full bg-burgundy-700 px-4 text-xs font-semibold text-surface hover:bg-burgundy-800 disabled:opacity-50"
                  >
                    {isWorking ? 'Clearing…' : 'Clear all my data'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStatusMessage(null)
                  setConfirmMode('all')
                }}
                className="min-h-[42px] w-full rounded-full border border-dusty-300 bg-dusty-50 px-4 py-2 text-xs font-semibold text-burgundy-700 transition hover:bg-dusty-100 sm:w-auto sm:self-start"
              >
                Clear all my data
              </button>
            )}
          </div>
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          To delete only Ask AI conversations without touching cycle records,
          open Ask AI → <strong>Permissions &amp; Status</strong> →{' '}
          <strong>Clear Chat History</strong>.
        </p>
      </Card>
    </div>
  )
}
