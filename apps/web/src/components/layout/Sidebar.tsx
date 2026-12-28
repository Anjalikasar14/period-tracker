import { useRef } from 'react'
import { NAV_ITEMS } from '../../data/mockData'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import type { NavId } from '../../types/tracker'
import { LeafSprig, WhiteBlossom } from '../ui/Botanicals'
import {
  CloseIcon,
  DashboardIcon,
  HelpCircleIcon,
  HistoryIcon,
  InfoIcon,
  InsightsIcon,
  MenuIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  ProfileIcon,
  SettingsIcon,
} from '../ui/Icons'

type SidebarProps = {
  activeNav: NavId
  onSelectNav: (navId: NavId) => void
  isMobileOpen: boolean
  onToggleMobile: () => void
  onCloseMobile: () => void
  isCollapsed: boolean
  onToggleCollapse: () => void
  inertWhenModalOpen?: boolean
}

function NavIcon({ id, className }: { id: NavId; className?: string }) {
  switch (id) {
    case 'dashboard':
      return <DashboardIcon className={className} />
    case 'history':
      return <HistoryIcon className={className} />
    case 'insights':
      return <InsightsIcon className={className} />
    case 'profile':
      return <ProfileIcon className={className} />
    case 'settings':
      return <SettingsIcon className={className} />
    case 'faqs':
      return <HelpCircleIcon className={className} />
  }
}

function SidebarContent({
  activeNav,
  onSelectNav,
  onCloseMobile,
  showCloseButton,
  isCollapsed,
  onToggleCollapse,
}: {
  activeNav: NavId
  onSelectNav: (navId: NavId) => void
  onCloseMobile: () => void
  showCloseButton: boolean
  isCollapsed: boolean
  onToggleCollapse?: () => void
}) {
  return (
    <div
      className={`flex h-full flex-col justify-between ${
        isCollapsed ? 'px-2.5 py-4' : 'p-4'
      }`}
    >
      <div>
        {/* Brand header */}
        <div
          className={`flex items-center pb-6 ${
            isCollapsed ? 'flex-col gap-2.5' : 'justify-between gap-2 px-1'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onSelectNav('dashboard')
              onCloseMobile()
            }}
            aria-label="Go to HerSpace Dashboard"
            title={isCollapsed ? 'HerSpace — Dashboard' : undefined}
            className={`flex items-center rounded-2xl text-left transition hover:opacity-85 ${
              isCollapsed ? 'justify-center' : 'gap-2.5 min-w-0'
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-petal-pink/80 ring-1 ring-dusty-200/90">
              <WhiteBlossom className="h-6 w-6" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <p className="truncate font-serif text-[17px] font-semibold tracking-tight text-burgundy-700">
                  HerSpace
                </p>
                <p className="truncate text-[10px] text-ink-muted">
                  Your cycle, your pace
                </p>
              </div>
            )}
          </button>

          {showCloseButton && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation links */}
        <nav aria-label="Main navigation" className="space-y-1">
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
                aria-label={isCollapsed ? item.label : undefined}
                title={isCollapsed ? item.label : undefined}
                className={`flex min-h-[42px] w-full items-center rounded-xl text-sm font-medium transition ${
                  isCollapsed
                    ? 'justify-center px-0 py-2'
                    : 'gap-2.5 px-3 py-2 text-left'
                } ${
                  isActive
                    ? 'bg-sage-100 text-sage-800 ring-1 ring-sage-300'
                    : 'text-ink-secondary hover:bg-surface-muted/80 hover:text-ink'
                }`}
              >
                <NavIcon
                  id={item.id}
                  className={`h-[18px] w-[18px] shrink-0 ${
                    isActive ? 'text-sage-800' : 'text-ink-muted'
                  }`}
                />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Footer: Private & Local note + desktop collapse/expand control */}
      <div className="space-y-2.5">
        {isCollapsed ? (
          <button
            type="button"
            onClick={() => onSelectNav('settings')}
            aria-label="Private and local storage settings"
            title="Private & Local — Manage data"
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-sage-200 bg-sage-50 text-sage-800 transition hover:bg-sage-100"
          >
            <InfoIcon className="h-[18px] w-[18px]" />
          </button>
        ) : (
          <div className="relative overflow-hidden rounded-2xl border border-sage-200 bg-sage-50 p-3.5">
            <LeafSprig className="absolute -right-1 -bottom-1 h-11 w-11 opacity-80" />
            <p className="relative text-[11px] font-semibold text-sage-800">
              Private &amp; Local
            </p>
            <p className="relative mt-1 pr-3 text-[11px] leading-relaxed text-ink-secondary">
              Saved locally in your browser (unencrypted).
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectNav('settings')
                onCloseMobile()
              }}
              className="relative mt-1.5 inline-flex min-h-[32px] items-center text-[11px] font-semibold text-burgundy-700 underline-offset-4 hover:underline"
            >
              Manage data →
            </button>
          </div>
        )}

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`flex min-h-[38px] w-full items-center rounded-xl border border-border-soft bg-canvas/80 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink ${
              isCollapsed ? 'justify-center px-0' : 'justify-between px-3'
            }`}
          >
            {!isCollapsed && <span>Collapse</span>}
            {isCollapsed ? (
              <PanelLeftOpenIcon className="h-[17px] w-[17px]" />
            ) : (
              <PanelLeftCloseIcon className="h-[17px] w-[17px]" />
            )}
          </button>
        )}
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
  isCollapsed,
  onToggleCollapse,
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
          aria-label="Go to HerSpace Dashboard"
          className="flex items-center justify-center gap-2 justify-self-center rounded-xl px-2 py-0.5 text-left transition hover:opacity-85"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-petal-pink/80 ring-1 ring-dusty-200/80">
            <WhiteBlossom className="h-5 w-5" />
          </div>
          <span className="truncate font-serif text-[17px] font-semibold tracking-tight text-burgundy-700">
            HerSpace
          </span>
        </button>

        <div aria-hidden="true" className="h-10 w-10" />
      </header>

      {/* Mobile slide-over drawer (always expanded) */}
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
            className="relative z-10 h-full w-[260px] max-w-[85vw] overflow-y-auto border-r border-border-soft bg-surface shadow-modal"
          >
            <SidebarContent
              activeNav={activeNav}
              onSelectNav={onSelectNav}
              onCloseMobile={onCloseMobile}
              showCloseButton={true}
              isCollapsed={false}
            />
          </aside>
        </div>
      )}

      {/* Desktop sticky vertical sidebar (~220px expanded, 68px collapsed) */}
      <aside
        inert={inertWhenModalOpen}
        className={`hidden transition-[width] duration-200 lg:sticky lg:top-0 lg:z-20 lg:flex lg:h-svh lg:shrink-0 lg:flex-col lg:overflow-x-hidden lg:border-r lg:border-border-soft lg:bg-surface ${
          isCollapsed ? 'lg:w-[68px]' : 'lg:w-[220px]'
        }`}
      >
        <SidebarContent
          activeNav={activeNav}
          onSelectNav={onSelectNav}
          onCloseMobile={onCloseMobile}
          showCloseButton={false}
          isCollapsed={isCollapsed}
          onToggleCollapse={onToggleCollapse}
        />
      </aside>
    </>
  )
}
