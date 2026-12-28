import type { NavId } from '../types/tracker'

export type AuthRoute =
  | { kind: 'auth'; mode: 'login' | 'register' | 'forgot' | 'reset' }

export type ProtectedRoute =
  | { kind: 'app'; nav: NavId; openAskAI?: boolean }
  | { kind: 'onboarding' }

export type AppRoute = AuthRoute | ProtectedRoute

const AUTH_PATHS: Record<AuthRoute['mode'], string> = {
  login: '/login',
  register: '/register',
  forgot: '/forgot-password',
  reset: '/reset-password',
}

export function parseRoute(pathname: string): AppRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/'

  switch (normalized) {
    case '/login':
      return { kind: 'auth', mode: 'login' }
    case '/register':
    case '/signup':
      return { kind: 'auth', mode: 'register' }
    case '/forgot-password':
      return { kind: 'auth', mode: 'forgot' }
    case '/reset-password':
      return { kind: 'auth', mode: 'reset' }
    case '/onboarding':
      return { kind: 'onboarding' }
    case '/history':
    case '/cycle-history':
      return { kind: 'app', nav: 'history' }
    case '/insights':
      return { kind: 'app', nav: 'insights' }
    case '/profile':
      return { kind: 'app', nav: 'profile' }
    case '/settings':
      return { kind: 'app', nav: 'settings' }
    case '/faqs':
    case '/faq':
      return { kind: 'app', nav: 'faqs' }
    case '/ask-ai':
      return { kind: 'app', nav: 'dashboard', openAskAI: true }
    case '/calendar':
    case '/dashboard':
    case '/':
    default:
      return { kind: 'app', nav: 'dashboard' }
  }
}

export function routeToPath(route: AppRoute): string {
  if (route.kind === 'auth') {
    return AUTH_PATHS[route.mode]
  }
  if (route.kind === 'onboarding') {
    return '/onboarding'
  }
  if (route.openAskAI) {
    return '/ask-ai'
  }
  if (route.nav === 'dashboard') return '/dashboard'
  return `/${route.nav}`
}

export function resolveEffectiveRoute(input: {
  pathname: string
  hasSession: boolean
  hasRecoverySession: boolean
  shouldOfferOnboarding: boolean
}): AppRoute {
  if (input.hasRecoverySession) {
    return { kind: 'auth', mode: 'reset' }
  }

  const parsed = parseRoute(input.pathname)

  if (!input.hasSession) {
    if (parsed.kind === 'auth' && parsed.mode !== 'reset') {
      return parsed
    }
    return { kind: 'auth', mode: 'login' }
  }

  // Authenticated user: never trap on auth routes.
  if (parsed.kind === 'auth') {
    return input.shouldOfferOnboarding
      ? { kind: 'onboarding' }
      : { kind: 'app', nav: 'dashboard' }
  }

  return parsed
}

export function syncBrowserPath(path: string, replace = false): void {
  if (typeof window === 'undefined') return
  if (window.location.pathname === path) return
  try {
    if (replace) {
      window.history.replaceState(null, '', path)
    } else {
      window.history.pushState(null, '', path)
    }
  } catch {
    // Ignore history API restrictions in embedded environments.
  }
}
