import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((element) => {
    if (element.hasAttribute('disabled')) return false
    if (element.getAttribute('aria-hidden') === 'true') return false
    return element.getClientRects().length > 0
  })
}

type UseDialogFocusOptions = {
  isOpen: boolean
  containerRef: RefObject<HTMLElement | null>
  onClose: () => void
}

/**
 * Manages modal/drawer keyboard focus: saves trigger focus, moves initial focus
 * inside the dialog, traps Tab/Shift+Tab, handles Escape, and restores focus on close.
 */
export function useDialogFocus({
  isOpen,
  containerRef,
  onClose,
}: UseDialogFocusOptions) {
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return
    const container = containerRef.current
    if (!container) return

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null

    const preferred = container.querySelector<HTMLElement>(
      '[data-dialog-initial-focus]',
    )
    const focusables = getFocusableElements(container)
    const initialTarget = preferred ?? focusables[0] ?? container
    initialTarget.focus({ preventScroll: false })

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }

      if (event.key !== 'Tab') return
      const activeContainer = containerRef.current
      if (!activeContainer) return

      const currentFocusables = getFocusableElements(activeContainer)
      if (currentFocusables.length === 0) {
        event.preventDefault()
        activeContainer.focus()
        return
      }

      const first = currentFocusables[0]
      const last = currentFocusables[currentFocusables.length - 1]
      const active = document.activeElement

      if (event.shiftKey) {
        if (active === first || !activeContainer.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last || !activeContainer.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true })
      }
    }
  }, [isOpen, containerRef])
}

type UseInlineConfirmFocusOptions = {
  isOpen: boolean
  focusRef: RefObject<HTMLElement | null>
  onCancel: () => void
}

/**
 * Moves focus to the safe action (e.g. Cancel) when an inline confirmation opens,
 * supports Escape to cancel, and restores focus to the trigger when dismissed.
 */
export function useInlineConfirmFocus({
  isOpen,
  focusRef,
  onCancel,
}: UseInlineConfirmFocusOptions) {
  const onCancelRef = useRef(onCancel)

  useEffect(() => {
    onCancelRef.current = onCancel
  }, [onCancel])

  useEffect(() => {
    if (!isOpen) return

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null

    focusRef.current?.focus({ preventScroll: false })

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancelRef.current()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true })
      }
    }
  }, [isOpen, focusRef])
}
