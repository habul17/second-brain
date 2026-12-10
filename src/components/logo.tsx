/** A hand-drawn infinity sign: the loop never quite closes, like a pen line. */
export function LogoMark({ className = "h-5 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 18" fill="none" aria-hidden="true" className={className}>
      <path
        d="M16 9.2 C 13 3.6, 4.2 2.8, 3.4 8.6 C 2.7 14.2, 11.6 15.4, 16 9 C 20.2 2.9, 28.6 3.4, 28.7 8.8 C 28.8 14.6, 20 14.9, 16.4 8.4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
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
