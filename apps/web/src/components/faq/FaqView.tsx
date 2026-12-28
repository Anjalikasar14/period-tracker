import { useMemo, useState } from 'react'
import {
  FAQ_CATEGORIES,
  filterFaqCategories,
  type FaqCategory,
} from '../../data/faqData'
import {
  DaisySprig,
  FloralCluster,
  RibbonTape,
  SparkleDoodle,
} from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { CloseIcon, InfoIcon, SparkleIcon } from '../ui/Icons'

type FaqViewProps = {
  onOpenAskAI: () => void
}

export function FaqView({ onOpenAskAI }: FaqViewProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<
    FaqCategory['id'] | 'all'
  >('all')
  const [openIds, setOpenIds] = useState<string[]>(['what-is-herspace'])

  const filteredCategories = useMemo(
    () => filterFaqCategories(FAQ_CATEGORIES, searchQuery, activeCategory),
    [searchQuery, activeCategory],
  )

  const totalMatches = useMemo(
    () =>
      filteredCategories.reduce(
        (sum, category) => sum + category.items.length,
        0,
      ),
    [filteredCategories],
  )

  function toggleItem(id: string) {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  return (
    <div className="space-y-6">
      {/* Intro & search card */}
      <Card className="relative overflow-hidden bg-gradient-to-br from-surface via-dusty-50/55 to-sage-50/45 p-5 sm:p-7">
        <RibbonTape
          tone="sage"
          className="pointer-events-none absolute -top-1 left-10 hidden h-3.5 w-20 -rotate-2 opacity-80 sm:block"
        />
        <SparkleDoodle className="pointer-events-none absolute top-5 right-6 hidden h-6 w-6 opacity-90 sm:block" />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <DaisySprig className="mt-0.5 hidden h-12 w-12 shrink-0 sm:block" />
            <div>
              <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700 sm:text-2xl">
                Questions, answered gently ♡
              </h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink-secondary">
                Honest, simple explanations about HerSpace, cycle tracking, Ask
                AI, and how your personal data stays protected.
              </p>
            </div>
          </div>
        </div>

        {/* Search input */}
        <div className="mt-5">
          <label htmlFor="faq-search-input" className="sr-only">
            Search FAQs by keyword
          </label>
          <div className="relative">
            <input
              id="faq-search-input"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search questions (e.g., backup, ovulation, permissions, late period)…"
              className="min-h-[46px] w-full rounded-2xl border border-border-strong bg-surface py-2.5 pr-11 pl-4 text-sm text-ink transition focus:border-burgundy-700 focus:ring-2 focus:ring-dusty-200"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear FAQ search"
                className="absolute top-1/2 right-2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-xl text-ink-muted transition hover:bg-surface-muted hover:text-burgundy-700"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Category filter pills */}
        <div
          role="group"
          aria-label="Filter FAQ categories"
          className="mt-4 flex flex-wrap gap-2"
        >
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            aria-pressed={activeCategory === 'all'}
            className={`min-h-[36px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              activeCategory === 'all'
                ? 'border-burgundy-700 bg-burgundy-700 text-surface'
                : 'border-border-soft bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
            }`}
          >
            All topics
          </button>
          {FAQ_CATEGORIES.map((category) => {
            const isSelected = activeCategory === category.id
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setActiveCategory(category.id)}
                aria-pressed={isSelected}
                className={`min-h-[36px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  isSelected
                    ? 'border-sage-300 bg-sage-100 text-sage-800 ring-1 ring-sage-300'
                    : 'border-border-soft bg-surface text-ink-secondary hover:border-sage-300 hover:bg-sage-50/70 hover:text-ink'
                }`}
              >
                {category.title}
              </button>
            )
          })}
        </div>

        <p
          role="status"
          aria-live="polite"
          className="mt-3 text-xs text-ink-muted"
        >
          Showing {totalMatches} {totalMatches === 1 ? 'question' : 'questions'}
          {searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : ''}
        </p>
      </Card>

      {/* Accordion categories */}
      {filteredCategories.length === 0 ? (
        <Card className="bg-surface p-8 text-center sm:p-12">
          <div className="mx-auto flex h-20 w-24 items-center justify-center rounded-full border border-dashed border-sage-300 bg-dusty-50/65">
            <FloralCluster className="h-16 w-20" />
          </div>
          <h3 className="mt-4 font-serif text-xl font-medium text-burgundy-700">
            No matching questions found
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-secondary">
            Try a simpler keyword like “backup”, “AI”, “cycle”, or “ovulation” —
            or ask directly in Ask AI.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setActiveCategory('all')
              }}
              className="min-h-[42px] rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              Reset search
            </button>
            <button
              type="button"
              onClick={onOpenAskAI}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-burgundy-700 px-5 py-2 text-xs font-semibold text-surface shadow-soft hover:bg-burgundy-800"
            >
              <SparkleIcon className="h-4 w-4" />
              <span>Open Ask AI</span>
            </button>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {filteredCategories.map((category) => (
            <Card key={category.id} className="p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
                  {category.title}
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {category.description}
                </p>
              </div>

              <div className="divide-y divide-border-soft rounded-2xl border border-border-soft bg-canvas/55">
                {category.items.map((item) => {
                  const isOpen =
                    openIds.includes(item.id) ||
                    searchQuery.trim().length >= 2
                  const buttonId = `faq-btn-${item.id}`
                  const panelId = `faq-panel-${item.id}`

                  return (
                    <div key={item.id}>
                      <h3>
                        <button
                          id={buttonId}
                          type="button"
                          onClick={() => toggleItem(item.id)}
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          className="flex min-h-[52px] w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-sm font-medium text-ink transition hover:bg-surface-muted/65 sm:px-5"
                        >
                          <span>{item.question}</span>
                          <span
                            aria-hidden="true"
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition ${
                              isOpen
                                ? 'border-dusty-300 bg-petal-pink/80 text-burgundy-700'
                                : 'border-border-soft bg-surface text-ink-muted'
                            }`}
                          >
                            {isOpen ? '−' : '+'}
                          </span>
                        </button>
                      </h3>

                      {isOpen && (
                        <div
                          id={panelId}
                          role="region"
                          aria-labelledby={buttonId}
                          className="bg-surface/90 px-4 pt-1 pb-4 text-sm leading-relaxed text-ink-secondary sm:px-5"
                        >
                          {item.answer}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Helpful footer prompt + honest disclaimer */}
      <Card className="flex flex-col gap-4 border-dusty-200 bg-dusty-50/60 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-secondary sm:text-sm">
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-burgundy-700" />
          <p>
            Still curious about a cycle question? Ask AI can explain general
            menstrual health concepts without sharing any personal data unless
            you opt in. Educational only — not medical advice.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAskAI}
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-full bg-burgundy-700 px-5 py-2 text-xs font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 sm:text-sm"
        >
          <SparkleIcon className="h-4 w-4" />
          <span>Ask AI</span>
        </button>
      </Card>
    </div>
  )
}
