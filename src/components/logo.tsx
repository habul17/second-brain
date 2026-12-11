import { TALLY } from "@/lib/brand-icon"

/** The logo: 13 as hand-drawn tally marks. */
export function LogoMark({ className = "h-5 w-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 77 24" fill="none" aria-hidden="true" className={className}>
      <path d={TALLY} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

export function Logo({ withName = true }: { withName?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2 font-semibold">
      <LogoMark />
      {withName && <span className="truncate font-hand text-[26px] leading-none font-bold">Second Brain</span>}
    </span>
  )
}
