import { useRef } from 'react'
import { NAV_ITEMS } from '../../data/mockData'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import type { NavId } from '../../types/tracker'
import { LeafSprig } from '../ui/Botanicals'
import {
  CalendarIcon,
  CloseIcon,
  DashboardIcon,
  DropletIcon,
  HistoryIcon,
  InsightsIcon,
  MenuIcon,
  ProfileIcon,
  SettingsIcon,
} from '../ui/Icons'

type SidebarProps = {
  activeNav: NavId
  onSelectNav: (navId: NavId) => void
  isMobileOpen: boolean
  onToggleMobile: () => void
  onCloseMobile: () => void
  inertWhenModalOpen?: boolean
}

function NavIcon({ id, className }: { id: NavId; className?: string }) {
  switch (id) {
    case 'dashboard':
      return <DashboardIcon className={className} />
    case 'calendar':
      return <CalendarIcon className={className} />
    case 'history':
      return <HistoryIcon className={className} />
    case 'insights':
      return <InsightsIcon className={className} />
    case 'profile':
      return <ProfileIcon className={className} />
    case 'settings':
      return <SettingsIcon className={className} />
  }
}

function SidebarContent({
  activeNav,
  onSelectNav,
  onCloseMobile,
  showCloseButton,
}: {
  activeNav: NavId
  onSelectNav: (navId: NavId) => void
  onCloseMobile: () => void
  showCloseButton: boolean
}) {
  return (
    <div className="flex h-full flex-col justify-between p-5">
      <div>
        <div className="flex items-center justify-between px-2 pb-8">
          <button
            type="button"
            onClick={() => {
              onSelectNav('dashboard')
              onCloseMobile()
            }}
            aria-label="Go to Period Tracker Dashboard"
            className="flex items-center gap-3 rounded-2xl text-left transition hover:opacity-85"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blush-100 text-blush-700 ring-1 ring-blush-200/70">
              <DropletIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif text-[17px] font-medium tracking-tight text-ink">
                Period Tracker
              </p>
              <p className="text-[11px] text-ink-muted">
                Your gentle cycle space
              </p>
            </div>
          </button>

          {showCloseButton && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav aria-label="Main navigation" className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id)
                  onCloseMobile()
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  isActive
                    ? 'bg-sage-100 text-sage-800 ring-1 ring-sage-300'
                    : 'text-ink-secondary hover:bg-surface-muted/80 hover:text-ink'
                }`}
              >
                <NavIcon
                  id={item.id}
                  className={`h-[18px] w-[18px] ${
                    isActive ? 'text-sage-800' : 'text-ink-muted'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-sage-200 bg-sage-50 p-4">
        <LeafSprig className="absolute -right-1 -bottom-1 h-12 w-12 opacity-80" />
        <p className="relative text-xs font-semibold text-sage-800">
          Private &amp; Local
        </p>
        <p className="relative mt-1.5 pr-4 text-xs leading-relaxed text-ink-secondary">
          Ye data sirf tumhare browser mein saved hai (unencrypted). Kahi bahar
          nahi jaata.
        </p>
        <button
          type="button"
          onClick={() => {
            onSelectNav('settings')
            onCloseMobile()
          }}
          className="relative mt-2 inline-flex min-h-[36px] items-center text-xs font-semibold text-burgundy-700 underline-offset-4 hover:underline"
        >
          Data manage karo →
        </button>
      </div>
    </div>
  )
}

export function Sidebar({
  activeNav,
  onSelectNav,
  isMobileOpen,
  onToggleMobile,
  onCloseMobile,
  inertWhenModalOpen = false,
}: SidebarProps) {
  const mobileDrawerRef = useRef<HTMLElement | null>(null)

  useDialogFocus({
    isOpen: isMobileOpen,
    containerRef: mobileDrawerRef,
    onClose: onCloseMobile,
  })

  return (
    <>
      {/* Mobile sticky top bar */}
      <header
        inert={inertWhenModalOpen || isMobileOpen}
        className="sticky top-0 z-30 grid grid-cols-[40px_1fr_40px] items-center border-b border-border-soft bg-surface/92 px-3 py-3 backdrop-blur-md sm:px-4 lg:hidden"
      >
        <button
          type="button"
          onClick={onToggleMobile}
          aria-label="Open navigation menu"
          aria-expanded={isMobileOpen}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-soft bg-surface text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
        >
          <MenuIcon className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectNav('dashboard')
            onCloseMobile()
          }}
          aria-label="Go to Period Tracker Dashboard"
          className="flex items-center justify-center gap-2.5 justify-self-center rounded-xl px-2 py-0.5 text-left transition hover:opacity-85"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blush-100 text-blush-700">
            <DropletIcon className="h-4 w-4" />
          </div>
          <span className="truncate font-serif text-base font-medium text-ink">
            Period Tracker
          </span>
        </button>

        <div aria-hidden="true" className="h-10 w-10" />
      </header>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]"
          />
          <aside
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            className="relative z-10 h-full w-72 max-w-[85vw] overflow-y-auto border-r border-border-soft bg-surface shadow-modal"
          >
            <SidebarContent
              activeNav={activeNav}
              onSelectNav={onSelectNav}
              onCloseMobile={onCloseMobile}
              showCloseButton={true}
            />
          </aside>
        </div>
      )}

      {/* Desktop fixed sidebar */}
      <aside
        inert={inertWhenModalOpen}
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-border-soft lg:bg-surface/95"
      >
        <SidebarContent
          activeNav={activeNav}
          onSelectNav={onSelectNav}
          onCloseMobile={onCloseMobile}
          showCloseButton={false}
        />
      </aside>
    </>
  )
}
