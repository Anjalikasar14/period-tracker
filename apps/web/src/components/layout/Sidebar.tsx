import { NAV_ITEMS } from '../../data/mockData'
import type { NavId } from '../../types/tracker'
import {
  CalendarIcon,
  CloseIcon,
  DashboardIcon,
  DropletIcon,
  HistoryIcon,
  InsightsIcon,
  MenuIcon,
  SettingsIcon,
} from '../ui/Icons'

type SidebarProps = {
  activeNav: NavId
  onSelectNav: (navId: NavId) => void
  isMobileOpen: boolean
  onToggleMobile: () => void
  onCloseMobile: () => void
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
        <div className="flex items-center justify-between px-2 pb-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blush-100 text-blush-600 shadow-sm">
              <DropletIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight text-ink">
                Period Tracker
              </p>
              <p className="text-xs text-ink-muted">Calm cycle journal</p>
            </div>
          </div>

          {showCloseButton && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-xl p-2 text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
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
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  isActive
                    ? 'bg-blush-50 text-blush-700 ring-1 ring-blush-200/80'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <NavIcon
                  id={item.id}
                  className={`h-[18px] w-[18px] ${
                    isActive ? 'text-blush-600' : 'text-ink-muted'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      <div className="rounded-2xl border border-lavender-200/70 bg-lavender-50/80 p-4">
        <p className="text-xs font-semibold text-lavender-700">
          Local Browser Storage
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          Stored unencrypted in this browser only. Never sent to a server.
        </p>
        <button
          type="button"
          onClick={() => {
            onSelectNav('settings')
            onCloseMobile()
          }}
          className="mt-2.5 text-xs font-medium text-lavender-700 underline-offset-2 hover:underline"
        >
          Manage local data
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
}: SidebarProps) {
  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border-soft bg-surface/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blush-100 text-blush-600">
            <DropletIcon className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold text-ink">Period Tracker</span>
        </div>

        <button
          type="button"
          onClick={onToggleMobile}
          aria-label="Open navigation menu"
          aria-expanded={isMobileOpen}
          className="rounded-xl border border-border-soft bg-surface p-2 text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
        >
          <MenuIcon className="h-5 w-5" />
        </button>
      </header>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={onCloseMobile}
            className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-border-soft bg-surface shadow-modal">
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
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-border-soft lg:bg-surface/95">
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
