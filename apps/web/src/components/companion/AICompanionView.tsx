import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { useInlineConfirmFocus } from '../../hooks/useDialogFocus'
import {
  fetchCompanionStatus,
  sendCompanionMessage,
} from '../../lib/companionApi'
import {
  buildCompanionContext,
  describeIncludedContext,
} from '../../lib/companionContext'
import {
  DEFAULT_THREAD_ID,
  clearCompanionMessages,
  deriveThreadTitle,
  loadCompanionData,
  saveCompanionData,
} from '../../lib/companionStorage'
import type {
  CompanionMessage,
  CompanionPermissions,
  CompanionStatusResponse,
  CompanionThread,
  CompanionUsedContextSummary,
} from '../../types/companion'
import type {
  CyclePreferences,
  CycleSummary,
  DailyLogEntry,
  DateString,
  PeriodLogEntry,
} from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { FloralCluster, LeafSprig, WavyRule } from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { CloseIcon, InfoIcon, SparkleIcon } from '../ui/Icons'
import { AskAIConsentModal } from './AskAIConsentModal'

type AICompanionViewProps = {
  periodRecords: readonly PeriodLogEntry[]
  cycleSummary: CycleSummary
  logsByDate: Record<DateString, DailyLogEntry>
  cyclePreferences: CyclePreferences
  accessToken?: string | null
  onUnauthorized?: () => void
  mode?: 'page' | 'drawer'
  isVisible?: boolean
  onClose?: () => void
  onConsentModalOpenChange?: (isOpen: boolean) => void
  onMessagesCountChange?: (count: number) => void
}

const STARTER_PROMPTS = [
  {
    category: 'Cycle Education',
    text: 'Explain follicular vs luteal phase in simple language.',
  },
  {
    category: 'Cycle Education',
    text: 'Why do period cramps happen and what gentle habits help?',
  },
  {
    category: 'Wellness',
    text: 'Iron-rich foods and hydration ideas during periods.',
  },
  {
    category: 'Wellness',
    text: 'How can sleep and stress affect cycle regularity?',
  },
]

const MESSAGE_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
})

function formatContextSummaryPills(
  summary: CompanionUsedContextSummary | null | undefined,
): string[] {
  if (!summary) return []
  const labels: string[] = []
  if (summary.includedPeriodHistory) labels.push('recorded cycle history')
  if (summary.includedDailyLogs) labels.push('recent daily check-ins')
  if (summary.includedProfile) labels.push('profile preferences')
  return labels
}

function makeThreadId(): string {
  return `thread-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function makeMessageId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function AICompanionView({
  periodRecords,
  cycleSummary,
  logsByDate,
  cyclePreferences,
  accessToken = null,
  onUnauthorized,
  mode = 'page',
  isVisible = true,
  onClose,
  onConsentModalOpenChange,
  onMessagesCountChange,
}: AICompanionViewProps) {
  const [initialState] = useState(() => loadCompanionData())
  const [permissions, setPermissions] = useState<CompanionPermissions>(
    initialState.data.permissions,
  )
  const [consentCompleted, setConsentCompleted] = useState<boolean>(
    initialState.data.consentCompleted === true,
  )
  const [isConsentModalOpen, setIsConsentModalOpen] = useState(false)
  const [pendingMessage, setPendingMessage] = useState<string | null>(null)
  const [threads, setThreads] = useState<CompanionThread[]>(
    initialState.data.threads ?? [],
  )
  const [activeThreadId, setActiveThreadId] = useState<string>(
    initialState.data.activeThreadId ?? DEFAULT_THREAD_ID,
  )
  const [messages, setMessages] = useState<CompanionMessage[]>(
    initialState.data.messages,
  )
  const [storageWarning, setStorageWarning] = useState<string | null>(
    initialState.warning,
  )
  const [status, setStatus] = useState<CompanionStatusResponse | null>(null)
  const [isCheckingStatus, setIsCheckingStatus] = useState(true)
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [requestError, setRequestError] = useState<{
    message: string
    safetyMessage?: string | null
  } | null>(null)
  const [isConfirmingClear, setIsConfirmingClear] = useState(false)
  const [isControlsOpen, setIsControlsOpen] = useState(false)

  const cancelClearRef = useRef<HTMLButtonElement | null>(null)
  const threadEndRef = useRef<HTMLDivElement | null>(null)
  const isDrawer = mode === 'drawer'

  useInlineConfirmFocus({
    isOpen: isConfirmingClear,
    focusRef: cancelClearRef,
    onCancel: () => setIsConfirmingClear(false),
  })

  async function refreshStatus() {
    setIsCheckingStatus(true)
    const next = await fetchCompanionStatus()
    setStatus(next)
    setIsCheckingStatus(false)
  }

  useEffect(() => {
    let active = true
    fetchCompanionStatus().then((next) => {
      if (!active) return
      setStatus(next)
      setIsCheckingStatus(false)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isVisible) return
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [isVisible, messages.length, isSending])

  const loggedDaysCount = Object.values(logsByDate).filter(
    (entry) =>
      entry.flow !== null || entry.mood !== null || entry.symptoms.length > 0,
  ).length

  const sharedPreview = describeIncludedContext(
    permissions,
    periodRecords.length,
    loggedDaysCount,
  )

  useEffect(() => {
    onConsentModalOpenChange?.(isConsentModalOpen)
  }, [isConsentModalOpen, onConsentModalOpenChange])

  const totalSavedMessages = threads.reduce(
    (sum, thread) => sum + thread.messages.length,
    0,
  )
  const effectiveSavedCount =
    threads.length > 0 ? totalSavedMessages : messages.length

  useEffect(() => {
    onMessagesCountChange?.(effectiveSavedCount)
  }, [effectiveSavedCount, onMessagesCountChange])

  function upsertThreadList(
    baseThreads: CompanionThread[],
    threadId: string,
    nextMessages: CompanionMessage[],
  ): CompanionThread[] {
    if (nextMessages.length === 0) return baseThreads
    const updatedAt =
      nextMessages[nextMessages.length - 1]?.createdAt ??
      new Date().toISOString()
    const nextThread: CompanionThread = {
      id: threadId,
      title: deriveThreadTitle(nextMessages),
      updatedAt,
      messages: nextMessages,
    }
    const existingIndex = baseThreads.findIndex((t) => t.id === threadId)
    if (existingIndex === -1) return [...baseThreads, nextThread]
    return baseThreads.map((t, i) => (i === existingIndex ? nextThread : t))
  }

  function persistState(
    nextPermissions: CompanionPermissions,
    nextMessages: CompanionMessage[],
    nextConsentCompleted: boolean = consentCompleted,
    nextThreads: CompanionThread[] = threads,
    nextActiveThreadId: string = activeThreadId,
  ) {
    const result = saveCompanionData({
      schemaVersion: 1,
      permissions: nextPermissions,
      consentCompleted: nextConsentCompleted,
      messages: nextMessages,
      threads: nextThreads,
      activeThreadId: nextActiveThreadId,
    })
    if (result.ok) {
      setStorageWarning(null)
    } else {
      setStorageWarning(result.error.message)
    }
  }

  function handleStartNewChat() {
    if (messages.length === 0) return
    const nextThreadId = makeThreadId()
    setActiveThreadId(nextThreadId)
    setMessages([])
    setDraft('')
    setRequestError(null)
    persistState(permissions, [], consentCompleted, threads, nextThreadId)
  }

  function handleSelectThread(threadId: string) {
    const target = threads.find((t) => t.id === threadId)
    if (!target) return
    setActiveThreadId(target.id)
    setMessages(target.messages)
    setRequestError(null)
    persistState(permissions, target.messages, consentCompleted, threads, target.id)
  }

  function handleTogglePermission(key: keyof CompanionPermissions) {
    const nextPermissions: CompanionPermissions = {
      ...permissions,
      [key]: !permissions[key],
    }
    setPermissions(nextPermissions)
    persistState(nextPermissions, messages, true, threads, activeThreadId)
    setConsentCompleted(true)
  }

  async function dispatchMessage(
    trimmed: string,
    activePermissions: CompanionPermissions,
    activeConsentCompleted: boolean,
  ) {
    setRequestError(null)
    setIsSending(true)

    const userMessage: CompanionMessage = {
      id: makeMessageId(),
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    }

    const previousMessages = messages
    const currentThreadId = activeThreadId || makeThreadId()
    const withUser = [...previousMessages, userMessage]
    const threadsWithUser = upsertThreadList(threads, currentThreadId, withUser)
    setActiveThreadId(currentThreadId)
    setMessages(withUser)
    setThreads(threadsWithUser)
    setDraft('')
    persistState(
      activePermissions,
      withUser,
      activeConsentCompleted,
      threadsWithUser,
      currentThreadId,
    )

    const filteredContext = buildCompanionContext({
      permissions: activePermissions,
      periodRecords,
      cycleSummary,
      logsByDate,
      cyclePreferences,
    })

    const result = await sendCompanionMessage({
      accessToken,
      message: trimmed,
      history: previousMessages,
      permissions: activePermissions,
      context: filteredContext,
    })

    if (result.ok) {
      const assistantMessage: CompanionMessage = {
        id: makeMessageId(),
        role: 'assistant',
        content: result.reply,
        createdAt: new Date().toISOString(),
        safetyNotice: result.safetyNotice,
        usedContextSummary: result.usedContextSummary,
        provider: result.provider,
        model: result.model,
      }
      const nextMessages = [...withUser, assistantMessage]
      const nextThreads = upsertThreadList(
        threadsWithUser,
        currentThreadId,
        nextMessages,
      )
      setMessages(nextMessages)
      setThreads(nextThreads)
      persistState(
        activePermissions,
        nextMessages,
        activeConsentCompleted,
        nextThreads,
        currentThreadId,
      )
    } else {
      if (result.code === 'UNAUTHORIZED') {
        onUnauthorized?.()
      }
      setRequestError({
        message: result.message,
        safetyMessage: result.safetyNotice?.message ?? null,
      })
    }

    setIsSending(false)
  }

  async function submitText(rawText: string) {
    const trimmed = rawText.trim()
    if (!trimmed || isSending) return

    // Show the explicit data-sharing privacy check BEFORE sending the first message.
    if (!consentCompleted) {
      setPendingMessage(trimmed)
      setIsConsentModalOpen(true)
      return
    }

    await dispatchMessage(trimmed, permissions, true)
  }

  function handleConfirmConsent(selectedPermissions: CompanionPermissions) {
    setPermissions(selectedPermissions)
    setConsentCompleted(true)
    setIsConsentModalOpen(false)
    persistState(selectedPermissions, messages, true)

    if (pendingMessage) {
      const queued = pendingMessage
      setPendingMessage(null)
      void dispatchMessage(queued, selectedPermissions, true)
    }
  }

  function handleDismissConsent() {
    setIsConsentModalOpen(false)
    setPendingMessage(null)
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitText(draft)
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submitText(draft)
    }
  }

  function handleConfirmClearChat() {
    const result = clearCompanionMessages(permissions, consentCompleted)
    setThreads([])
    setActiveThreadId(DEFAULT_THREAD_ID)
    setMessages([])
    setRequestError(null)
    setIsConfirmingClear(false)
    if (result.ok) {
      setStorageWarning(null)
    } else {
      setStorageWarning(result.error.message)
    }
  }

  const permissionItems: {
    key: keyof CompanionPermissions
    title: string
    description: string
  }[] = [
    {
      key: 'allowPeriodHistory',
      title: 'Period history & cycle summary',
      description: `${periodRecords.length} logged ${
        periodRecords.length === 1 ? 'period' : 'periods'
      }, avg length & estimated window (estimates only).`,
    },
    {
      key: 'allowDailyLogs',
      title: 'Recent daily flow, mood & symptoms',
      description: `Up to 14 explicitly logged days (${loggedDaysCount} available). Unlogged days are never sent as "No bleeding".`,
    },
    {
      key: 'allowProfile',
      title: 'Personal profile & preferences',
      description:
        'Display name, usual cycle/period preferences, regularity, height & weight (never used for ovulation math).',
    },
  ]

  const activePermissionCount = [
    permissions.allowPeriodHistory,
    permissions.allowDailyLogs,
    permissions.allowProfile,
  ].filter(Boolean).length

  const statusBadge = (
    <Badge variant={status?.configured ? 'lavender' : 'blush'}>
      {isCheckingStatus
        ? 'Checking…'
        : status?.configured
          ? 'Connected'
          : 'Not configured'}
    </Badge>
  )

  const statusBody = (
    <>
      <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
        {isCheckingStatus
          ? 'Checking the local AI backend status…'
          : (status?.message ?? 'AI backend status is currently unavailable.')}
      </p>

      {!isCheckingStatus && !status?.configured && (
        <div className="mt-3 rounded-2xl border border-border-soft bg-canvas p-3 text-[11px] leading-relaxed text-ink-secondary">
          <p className="font-semibold text-burgundy-700">
            Setup needed (server-side only):
          </p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-4">
            <li>
              Copy <code className="font-mono">apps/api/.env.example</code> to{' '}
              <code className="font-mono">apps/api/.env</code>.
            </li>
            <li>
              Set <code className="font-mono">AI_PROVIDER</code> (
              <code className="font-mono">gemini</code> or{' '}
              <code className="font-mono">openai-compatible</code>) and{' '}
              <code className="font-mono">AI_API_KEY</code>.
            </li>
            <li>
              Run{' '}
              <code className="font-mono">
                npm --workspace=@period-tracker/api run dev
              </code>
              .
            </li>
          </ol>
        </div>
      )}

      <button
        type="button"
        onClick={() => void refreshStatus()}
        disabled={isCheckingStatus}
        className="mt-3 inline-flex min-h-[36px] items-center rounded-full border border-border-strong bg-surface px-3.5 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink disabled:opacity-50"
      >
        Recheck status
      </button>
    </>
  )

  const permissionsBody = (
    <>
      <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
        Sab permissions default OFF hain. Sirf wahi toggle ON karo jo is
        message ke liye share karna chahti ho.
      </p>

      <div className="mt-3.5 space-y-2">
        {permissionItems.map((item) => {
          const checked = permissions[item.key]
          return (
            <label
              key={item.key}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
                checked
                  ? 'border-sage-300 bg-sage-50/80'
                  : 'border-border-soft bg-canvas/70 hover:border-border-strong'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => handleTogglePermission(item.key)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-border-strong accent-sage-700"
              />
              <span className="space-y-0.5">
                <span className="block text-xs font-semibold text-ink">
                  {item.title}
                </span>
                <span className="block text-[11px] leading-relaxed text-ink-muted">
                  {item.description}
                </span>
              </span>
            </label>
          )
        })}
      </div>

      <div className="mt-3 rounded-2xl border border-dusty-200 bg-dusty-50/75 px-3.5 py-2.5 text-[11px] leading-relaxed text-ink-secondary">
        <strong className="font-semibold text-burgundy-700">
          Next message shares:{' '}
        </strong>
        {sharedPreview.length > 0
          ? sharedPreview.join(' · ')
          : 'Nothing personal — general education only.'}
      </div>

      <button
        type="button"
        onClick={() => setIsConsentModalOpen(true)}
        className="mt-3 inline-flex min-h-[36px] items-center rounded-full border border-border-strong bg-surface px-3.5 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
      >
        Review privacy check
      </button>
    </>
  )

  const clearHistoryBody = (
    <>
      {threads.length > 0 && (
        <div className="mb-3 space-y-1.5">
          <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            Saved conversations ({threads.length})
          </p>
          <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
            {[...threads].reverse().map((thread) => (
              <button
                key={thread.id}
                type="button"
                onClick={() => handleSelectThread(thread.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                  thread.id === activeThreadId && messages.length > 0
                    ? 'border-sage-300 bg-sage-50 font-semibold text-sage-800'
                    : 'border-border-soft bg-canvas text-ink-secondary hover:bg-surface-muted'
                }`}
              >
                <span className="truncate">{thread.title}</span>
                <span className="shrink-0 text-[10px] text-ink-muted">
                  {thread.messages.length}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
        Chats sirf is browser mein plain text (
        <code className="font-mono">localStorage</code>) saved hain — HerSpace
        data se alag key mein.
      </p>

      {isConfirmingClear ? (
        <div
          role="alertdialog"
          aria-labelledby="clear-chat-confirm-title"
          className="mt-3 space-y-2.5 rounded-xl border border-dusty-300 bg-dusty-50 p-3.5"
        >
          <p
            id="clear-chat-confirm-title"
            className="text-xs font-semibold text-burgundy-700"
          >
            Clear {effectiveSavedCount}{' '}
            {effectiveSavedCount === 1 ? 'chat message' : 'chat messages'}
            {threads.length > 1 ? ` across ${threads.length} chats` : ''}?
          </p>
          <p className="text-[11px] text-ink-secondary">
            This permanently deletes all saved Ask AI conversations from this
            browser. Your period history, daily logs, profile, and permission
            choices stay safe.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              ref={cancelClearRef}
              type="button"
              onClick={() => setIsConfirmingClear(false)}
              className="min-h-[36px] rounded-full border border-border-strong bg-surface px-3.5 text-xs font-medium text-ink-secondary hover:bg-surface-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmClearChat}
              className="min-h-[36px] rounded-full bg-burgundy-700 px-3.5 text-xs font-semibold text-surface hover:bg-burgundy-800"
            >
              Clear chat history
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={effectiveSavedCount === 0}
          onClick={() => setIsConfirmingClear(true)}
          className="mt-3 inline-flex min-h-[36px] items-center rounded-full border border-dusty-200 bg-dusty-50 px-4 text-xs font-semibold text-burgundy-700 transition hover:bg-dusty-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Clear chat history
        </button>
      )}
    </>
  )

  const chatThreadContent = (
    <>
      {messages.length === 0 ? (
        <div
          className={`flex flex-col items-center text-center ${
            isDrawer ? 'justify-start py-2' : 'justify-center py-6'
          }`}
        >
          <div
            className={`flex items-center justify-center rounded-full border border-dashed border-sage-300 bg-dusty-50/60 ${
              isDrawer ? 'h-18 w-22' : 'h-22 w-26'
            }`}
          >
            <FloralCluster className={isDrawer ? 'h-14 w-18' : 'h-18 w-22'} />
          </div>
          <p className="mt-3.5 font-serif text-lg font-medium text-burgundy-700">
            Ask anything about your cycle or wellness ♡
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">
            Clear, science-backed answers in friendly language. No personal data
            is shared unless you turn on a permission toggle.
          </p>

          <div
            className={`mt-4 grid w-full gap-2 ${
              isDrawer ? 'grid-cols-1' : 'max-w-xl grid-cols-1 sm:grid-cols-2'
            }`}
          >
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt.text}
                type="button"
                onClick={() => void submitText(prompt.text)}
                disabled={isSending}
                className="rounded-2xl border border-border-soft bg-canvas/85 p-3 text-left transition hover:border-sage-300 hover:bg-sage-50/70 disabled:opacity-50"
              >
                <span className="block text-[10px] font-semibold tracking-wider text-sage-800 uppercase">
                  {prompt.category}
                </span>
                <span className="mt-1 block text-xs leading-snug text-ink">
                  {prompt.text}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        messages.map((message) => {
          const isUser = message.role === 'user'
          const contextPills = formatContextSummaryPills(
            message.usedContextSummary,
          )
          return (
            <div
              key={message.id}
              className={`flex flex-col gap-1.5 ${
                isUser ? 'items-end' : 'items-start'
              }`}
            >
              {message.safetyNotice && (
                <div
                  role="alert"
                  className="max-w-[92%] rounded-2xl border border-burgundy-700/40 bg-dusty-100/80 px-4 py-3 text-xs leading-relaxed text-burgundy-800"
                >
                  <strong className="font-semibold">Safety note: </strong>
                  {message.safetyNotice.message}
                </div>
              )}

              <div
                className={`max-w-[92%] rounded-[22px] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  isDrawer ? '' : 'sm:max-w-[82%]'
                } ${
                  isUser
                    ? 'bg-burgundy-700 text-surface'
                    : 'border border-sage-200 bg-sage-50/70 text-ink'
                }`}
              >
                <span className="sr-only">{isUser ? 'You: ' : 'Ask AI: '}</span>
                {message.content}
              </div>

              <div className="flex flex-wrap items-center gap-2 px-1 text-[10px] text-ink-muted">
                <span>
                  {MESSAGE_TIME_FORMATTER.format(new Date(message.createdAt))}
                </span>
                {!isUser && contextPills.length > 0 && (
                  <span className="text-sage-800">
                    · Based on your {contextPills.join(', ')}
                  </span>
                )}
                {!isUser && contextPills.length === 0 && (
                  <span>· General educational answer — no personal data used</span>
                )}
              </div>
            </div>
          )
        })
      )}

      {isSending && (
        <div className="flex items-start">
          <div className="rounded-[22px] border border-sage-200 bg-sage-50/60 px-4 py-2.5 text-xs text-sage-800">
            Thinking…
          </div>
        </div>
      )}

      {requestError && (
        <div className="space-y-2">
          {requestError.safetyMessage && (
            <div
              role="alert"
              className="rounded-2xl border border-burgundy-700/40 bg-dusty-100/80 px-4 py-3 text-xs leading-relaxed text-burgundy-800"
            >
              <strong className="font-semibold">Safety note: </strong>
              {requestError.safetyMessage}
            </div>
          )}
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-dusty-300 bg-dusty-50 px-4 py-3 text-xs leading-relaxed text-burgundy-700"
          >
            <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{requestError.message}</span>
          </div>
        </div>
      )}

      <div ref={threadEndRef} />
    </>
  )

  const composerForm = (
    <form
      onSubmit={handleFormSubmit}
      className={
        isDrawer
          ? 'shrink-0 border-t border-border-soft bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
          : 'mt-5 border-t border-border-soft pt-4'
      }
    >
      <label htmlFor="companion-message-input" className="sr-only">
        Message Ask AI
      </label>
      <div
        className={
          isDrawer
            ? 'flex items-end gap-2'
            : 'flex flex-col gap-2.5 sm:flex-row sm:items-end'
        }
      >
        <textarea
          id="companion-message-input"
          rows={isDrawer ? 1 : 2}
          maxLength={2000}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleTextareaKeyDown}
          placeholder={
            isDrawer
              ? 'Ask about your cycle…'
              : 'Ask about periods, cycle phases, cramps, sleep, nutrition…'
          }
          className={`flex-1 resize-none rounded-2xl border border-border-strong bg-canvas text-sm leading-snug text-ink transition focus:border-burgundy-700 focus:ring-2 focus:ring-dusty-200 ${
            isDrawer
              ? 'min-h-[46px] overflow-y-auto px-3.5 py-3'
              : 'min-h-[52px] px-4 py-3'
          }`}
        />
        <button
          type="submit"
          disabled={isSending || draft.trim() === ''}
          className={`inline-flex shrink-0 items-center justify-center rounded-full bg-burgundy-700 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 disabled:cursor-not-allowed disabled:opacity-50 ${
            isDrawer ? 'min-h-[44px] px-4 py-2' : 'min-h-[46px] px-6 py-2.5'
          }`}
        >
          {isSending ? '…' : 'Send'}
        </button>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
        Educational &amp; wellness info only — not medical advice, diagnosis, or
        contraception guidance. Never share secrets or passwords here.
      </p>
    </form>
  )

  if (isDrawer) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-surface">
        {/* Compact slide-over header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border-soft bg-canvas/70 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-sage-200 bg-sage-50 text-sage-800">
              <SparkleIcon className="h-[18px] w-[18px]" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-serif text-base font-medium text-burgundy-700">
                Ask AI
              </h2>
              <p className="truncate text-[11px] text-ink-muted">
                Cycle &amp; wellness
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {statusBadge}
            {onClose && (
              <button
                type="button"
                data-dialog-initial-focus
                onClick={onClose}
                aria-label="Close Ask AI"
                title="Close"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* Permissions, connection status, New chat & history bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-border-soft bg-surface px-4 py-2">
          <button
            type="button"
            onClick={() => setIsControlsOpen((open) => !open)}
            aria-expanded={isControlsOpen}
            aria-controls="companion-drawer-controls"
            className="flex min-h-[34px] min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-2 text-left text-xs font-medium text-ink-secondary transition hover:bg-surface-muted/70 hover:text-ink"
          >
            <span className="truncate sm:hidden">Permissions</span>
            <span className="hidden truncate sm:inline">
              Permissions &amp; Status
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  activePermissionCount > 0
                    ? 'bg-sage-100 text-sage-800'
                    : 'bg-surface-muted text-ink-muted'
                }`}
              >
                {activePermissionCount}/3 permissions enabled
              </span>
              <span aria-hidden="true" className="text-[10px] text-ink-muted">
                {isControlsOpen ? '▲' : '▼'}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={handleStartNewChat}
            disabled={messages.length === 0}
            title="Start a fresh conversation without deleting earlier chats"
            className="inline-flex min-h-[32px] shrink-0 items-center rounded-full border border-border-soft bg-canvas px-3 text-[11px] font-semibold text-burgundy-700 transition hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            New chat
          </button>
        </div>

        {/* Unconfigured hint when controls are collapsed */}
        {!isControlsOpen && !isCheckingStatus && !status?.configured && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-dusty-200/80 bg-dusty-50/70 px-4 py-2 text-[11px] text-burgundy-700">
            <span className="truncate">
              Provider not configured yet (server-side setup needed).
            </span>
            <button
              type="button"
              onClick={() => setIsControlsOpen(true)}
              className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Setup
            </button>
          </div>
        )}

        {/* Collapsible Connection Status + 3 Granular Permissions + Clear Chat */}
        {isControlsOpen && (
          <div
            id="companion-drawer-controls"
            className="max-h-[48dvh] shrink-0 space-y-3 overflow-y-auto border-b border-border-soft bg-canvas/70 px-4 py-3.5"
          >
            <div className="rounded-2xl border border-border-soft bg-surface p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-sm font-medium text-burgundy-700">
                  Connection Status
                </h3>
                {statusBadge}
              </div>
              {statusBody}
            </div>

            <div className="rounded-2xl border border-border-soft bg-surface p-3.5">
              <h3 className="font-serif text-sm font-medium text-burgundy-700">
                Data Sharing Permissions
              </h3>
              {permissionsBody}
            </div>

            <div className="rounded-2xl border border-border-soft bg-surface p-3.5">
              <h3 className="font-serif text-sm font-medium text-burgundy-700">
                Local Chat History
              </h3>
              {clearHistoryBody}
            </div>
          </div>
        )}

        {storageWarning && (
          <div
            role="alert"
            className="mx-4 mt-3 flex shrink-0 items-start gap-2 rounded-2xl border border-sage-300 bg-sage-50 px-3 py-2 text-xs text-sage-800"
          >
            <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" />
            <span>{storageWarning}</span>
          </div>
        )}

        {/* Scrollable chat thread */}
        <div
          role="log"
          aria-live="polite"
          aria-label="Ask AI conversation"
          className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-4"
        >
          {chatThreadContent}
        </div>

        {composerForm}

        <AskAIConsentModal
          key={isConsentModalOpen ? 'consent-open' : 'consent-closed'}
          isOpen={isConsentModalOpen}
          initialPermissions={permissions}
          onContinue={handleConfirmConsent}
          onDismiss={handleDismissConsent}
        />
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left column: Provider status + Granular opt-in consent controls */}
      <div className="space-y-5 xl:col-span-4">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <LeafSprig className="h-7 w-7 shrink-0" />
              <h2 className="font-serif text-lg font-medium text-burgundy-700">
                Connection Status
              </h2>
            </div>
            {statusBadge}
          </div>
          {statusBody}
        </Card>

        <Card className="p-5">
          <h2 className="font-serif text-lg font-medium text-burgundy-700">
            Data Sharing Permissions
          </h2>
          {permissionsBody}
        </Card>

        <Card className="p-5">
          <h2 className="font-serif text-lg font-medium text-burgundy-700">
            Local Chat History
          </h2>
          {clearHistoryBody}
        </Card>
      </div>

      {/* Right column: Companion Chat Thread */}
      <div className="xl:col-span-8">
        <Card className="flex min-h-[540px] flex-col p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-sage-200 bg-sage-50 text-sage-800">
                <SparkleIcon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-serif text-xl font-medium text-burgundy-700">
                  Ask AI
                </h2>
                <p className="text-xs text-ink-muted">
                  Friendly &amp; science-informed · Cycle education &amp;
                  women&apos;s wellness
                </p>
              </div>
            </div>
            <Badge variant="lavender">Opt-in consent</Badge>
          </div>

          <WavyRule className="my-4 h-2.5 w-full opacity-75" />

          {storageWarning && (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2 rounded-2xl border border-sage-300 bg-sage-50 px-3.5 py-2.5 text-xs text-sage-800"
            >
              <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" />
              <span>{storageWarning}</span>
            </div>
          )}

          {/* Chat messages */}
          <div
            role="log"
            aria-live="polite"
            aria-label="Ask AI conversation"
            className="flex-1 space-y-4 overflow-y-auto pr-1"
          >
            {chatThreadContent}
          </div>

          {composerForm}
        </Card>
      </div>

      <AskAIConsentModal
        key={isConsentModalOpen ? 'consent-open' : 'consent-closed'}
        isOpen={isConsentModalOpen}
        initialPermissions={permissions}
        onContinue={handleConfirmConsent}
        onDismiss={handleDismissConsent}
      />
    </div>
  )
}
