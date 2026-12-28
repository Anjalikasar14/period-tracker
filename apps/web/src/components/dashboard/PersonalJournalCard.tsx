import { parseDateToUtcMs } from '@period-tracker/shared'
import { useState } from 'react'
import {
  MAX_JOURNAL_NOTE_LENGTH,
  type JournalNote,
} from '../../lib/journalStorage'
import type { DateString } from '../../types/tracker'
import { Card } from '../ui/Card'
import { CheckIcon } from '../ui/Icons'

type PersonalJournalCardProps = {
  selectedDate: DateString
  notes: JournalNote[]
  onSaveNote: (date: DateString, content: string, existingId?: string) => boolean
  onDeleteNote: (noteId: string) => void
}

const NOTE_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatNoteDate(date: DateString): string {
  try {
    return NOTE_DATE_FORMATTER.format(new Date(parseDateToUtcMs(date)))
  } catch {
    return date
  }
}

export function PersonalJournalCard({
  selectedDate,
  notes,
  onSaveNote,
  onDeleteNote,
}: PersonalJournalCardProps) {
  const [draft, setDraft] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [savedFlag, setSavedFlag] = useState(false)

  const sortedNotes = [...notes].sort((a, b) =>
    b.date !== a.date
      ? b.date.localeCompare(a.date)
      : b.updatedAt.localeCompare(a.updatedAt),
  )

  function handleSave() {
    const trimmed = draft.trim()
    if (!trimmed) return
    const ok = onSaveNote(selectedDate, trimmed, editingId ?? undefined)
    if (ok) {
      setDraft('')
      setEditingId(null)
      setSavedFlag(true)
      window.setTimeout(() => setSavedFlag(false), 2500)
    }
  }

  function handleStartEdit(note: JournalNote) {
    setEditingId(note.id)
    setDraft(note.content)
    setConfirmDeleteId(null)
    setSavedFlag(false)
  }

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-soft pb-3">
        <div>
          <h2 className="font-serif text-xl font-medium text-burgundy-700">
            A little note to yourself.
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Optional private journal for {formatNoteDate(selectedDate)} — never
            shared with Ask AI.
          </p>
        </div>
        <span className="text-[11px] font-medium text-ink-muted tabular-nums">
          {notes.length} {notes.length === 1 ? 'note' : 'notes'}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        <label htmlFor="personal-journal-input" className="sr-only">
          Write a private personal note
        </label>
        <textarea
          id="personal-journal-input"
          rows={3}
          maxLength={MAX_JOURNAL_NOTE_LENGTH}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            setSavedFlag(false)
          }}
          placeholder="How did today feel? Anything you want to remember for next cycle…"
          className="w-full resize-none rounded-xl border border-border-strong bg-canvas px-4 py-3 text-sm leading-relaxed text-ink transition focus:border-burgundy-700 focus:ring-2 focus:ring-dusty-200"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null)
                  setDraft('')
                }}
                className="min-h-[36px] rounded-full border border-border-strong bg-surface px-3.5 text-xs font-medium text-ink-secondary hover:bg-surface-muted"
              >
                Cancel edit
              </button>
            )}
            {savedFlag && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1 text-xs font-medium text-sage-800"
              >
                <CheckIcon className="h-3.5 w-3.5 text-sage-700" />
                Saved locally
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={draft.trim() === ''}
            onClick={handleSave}
            className="min-h-[38px] rounded-full bg-burgundy-700 px-5 py-1.5 text-xs font-semibold text-surface transition hover:bg-burgundy-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {editingId ? 'Update note' : 'Save note'}
          </button>
        </div>
      </div>

      {sortedNotes.length > 0 && (
        <ul className="mt-5 divide-y divide-border-soft border-t border-border-soft">
          {sortedNotes.slice(0, 6).map((note) => (
            <li key={note.id} className="space-y-1.5 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                  {formatNoteDate(note.date)}
                </p>
                {confirmDeleteId === note.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-[11px] font-medium text-ink-secondary underline-offset-2 hover:underline"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteNote(note.id)
                        setConfirmDeleteId(null)
                        if (editingId === note.id) {
                          setEditingId(null)
                          setDraft('')
                        }
                      }}
                      className="text-[11px] font-semibold text-burgundy-700 underline-offset-2 hover:underline"
                    >
                      Confirm delete
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(note)}
                      className="text-[11px] font-medium text-ink-secondary underline-offset-2 hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(note.id)}
                      className="text-[11px] font-medium text-burgundy-700 underline-offset-2 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink-secondary">
                {note.content}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
