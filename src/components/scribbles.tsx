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

/**
 * A wobbly pen box drawn around its parent (the parent must be `relative`).
 * `strong` for the main action, otherwise a thinner grey pen.
 */
export function Outline({ strong }: { strong?: boolean }) {
  return (
    <svg viewBox="0 0 420 52" preserveAspectRatio="none" fill="none" aria-hidden="true" className={cn("pointer-events-none absolute inset-0 size-full transition-colors", strong ? "text-mark" : "text-muted-foreground/70 group-hover:text-foreground")}>
      <path
        d={strong ? "M10 6 C 120 2, 300 5, 412 4 C 417 18, 414 34, 416 47 C 300 50, 130 46, 6 49 C 3 34, 6 18, 10 6 Z" : "M7 5 C 120 3, 300 6, 414 4 C 417 18, 415 34, 416 47 C 300 50, 120 46, 5 48 C 3 34, 5 18, 7 5 Z"}
        stroke="currentColor"
        strokeWidth={strong ? 2 : 1.6}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

/**
 * The grey pen box for tall boxes (a list of rows). Outline stretches its wobble with the height,
 * so on a tall box the line runs into the text; here each side is its own strip, so the line stays
 * at the edge at any size. The four sides meet at the corners. (An SVG doesn't stretch between
 * left and right like a div, so each side gets its size in full.)
 */
export function PenBox() {
  const strip = "absolute overflow-visible"
  const pen = { stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", vectorEffect: "non-scaling-stroke" } as const
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-muted-foreground/70">
      <svg viewBox="0 0 420 12" preserveAspectRatio="none" fill="none" className={cn(strip, "top-0 left-1.5 h-3 w-[calc(100%-12px)]")}>
        <path d="M0 6 C 120 4, 300 7, 420 5" {...pen} />
      </svg>
      <svg viewBox="0 0 12 300" preserveAspectRatio="none" fill="none" className={cn(strip, "top-[5px] right-0 h-[calc(100%-10px)] w-3")}>
        <path d="M6 0 C 8 100, 5 200, 7 300" {...pen} />
      </svg>
      <svg viewBox="0 0 420 12" preserveAspectRatio="none" fill="none" className={cn(strip, "bottom-0 left-[5px] h-3 w-[calc(100%-10px)]")}>
        <path d="M420 7 C 300 9, 120 5, 0 8" {...pen} />
      </svg>
      <svg viewBox="0 0 12 300" preserveAspectRatio="none" fill="none" className={cn(strip, "top-1.5 left-0 h-[calc(100%-10px)] w-3")}>
        <path d="M5 300 C 3 200, 6 100, 6 0" {...pen} />
      </svg>
    </div>
  )
}

/** A wobbly pen line along the bottom of its parent, for text fields. Turns the accent colour when the field before it has focus. */
export function PenLine() {
  return (
    <svg viewBox="0 0 400 8" preserveAspectRatio="none" fill="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-2 w-full text-muted-foreground/60 transition-colors peer-focus:text-mark">
      <path d="M2 5 C 90 2, 200 7, 300 4 S 380 5, 398 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
