import { cn } from "cn"

// Hand-drawn marks in the accent colour. Decoration only: hidden from screen readers.

/** A wavy pen underline that stretches to the width of its parent. */
export function Underline({ className, thick }: { className?: string; thick?: boolean }) {
  return (
    <svg viewBox="0 0 200 14" preserveAspectRatio="none" fill="none" aria-hidden="true" className={cn("block h-3.5 w-full text-mark", className)}>
      <path d="M3 9 C 40 3, 90 12, 120 6 S 180 10, 197 4" stroke="currentColor" strokeWidth={thick ? 4 : 3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** A loose pen circle drawn around its parent (the parent must be `relative`). */
export function Circle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 250 87" preserveAspectRatio="none" fill="none" aria-hidden="true" className={cn("pointer-events-none absolute -inset-x-3.5 -inset-y-2.5 h-[calc(100%+20px)] w-[calc(100%+28px)] text-mark", className)}>
      <path d="M138 5 C 38 3, 3 26, 7 52 C 12 83, 200 85, 244 52 C 252 26, 200 4, 112 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** A curved arrow pointing down and to the right. */
export function Arrow({ className }: { className?: string }) {
  return (
    <svg width="70" height="40" viewBox="0 0 70 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className={cn("shrink-0", className)}>
      <path d="M4 6 C 20 34, 44 36, 64 22" />
      <path d="M52 18 L64 22 L58 33" />
    </svg>
  )
}
