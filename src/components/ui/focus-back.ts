import { useRef } from "react"

/**
 * For pop-ups: remembers what had the focus before, and gives it back when the pop-up closes
 * (Radix only does that when the pop-up has its own trigger button).
 */
export function useFocusBack() {
  const before = useRef<HTMLElement | null>(null)
  return {
    remember: () => {
      before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    },
    giveBack: (e: Event) => {
      const to = before.current
      if (!to?.isConnected || to === document.body) return
      e.preventDefault()
      to.focus({ preventScroll: true })
    },
  }
}
