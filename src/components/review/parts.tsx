"use client"

import { useEffect, type ReactNode } from "react"
import { highlight } from "sugar-high"
import { Check, Mic, MicOff, Square, X } from "lucide-react"
import { cn } from "cn"
import { Circle, Underline } from "@/components/scribbles"
import type { useSpeechRecognition } from "@/lib/speech-recognition"

type Voice = ReturnType<typeof useSpeechRecognition>

const RATINGS = [
  { value: 1, label: "Forgot" },
  { value: 2, label: "Shaky" },
  { value: 3, label: "Nailed it" },
] as const

function days(n: number) {
  return n <= 1 ? "tomorrow" : n < 30 ? `in ${n} days` : `in ${Math.round(n / 30)} months`
}

/** The page under the progress bar: just the words, centred. Problems go wide on a laptop. */
export function Stage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn("mx-auto grid w-full grid-cols-[minmax(0,1fr)] content-start gap-7 px-4 pt-7 pb-10 sm:px-7", wide ? "max-w-[1120px]" : "max-w-[660px]")}>
      {children}
    </div>
  )
}

/** The one thing to do next, pinned to the bottom of the screen. */
export function Dock({ children, className, wide = false }: { children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className={cn("sticky bottom-0 z-10 bg-background px-4 pt-3.5 pb-[max(1.125rem,env(safe-area-inset-bottom))] sm:px-7", className)}>
      <div className={cn("mx-auto grid w-full gap-2", wide ? "max-w-[1064px] sm:justify-items-end" : "max-w-[604px]")}>{children}</div>
    </div>
  )
}

/** The main button on a review screen: put an <Outline strong /> inside it. Full width on a phone. */
export const penButton =
  "group relative inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-lg px-6 font-semibold transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 active:translate-y-px disabled:opacity-60 sm:w-fit"

/** The question. `big` is the asking screen: large, underlined, with a handwritten tip under it. */
export function Heading({ children, sub, over, big }: { children: ReactNode; sub?: ReactNode; over?: ReactNode; big?: boolean }) {
  return (
    <div className={cn("grid", big ? "gap-4 pt-6 sm:pt-12" : "gap-2.5 pt-4 sm:pt-8")}>
      {over && <p className="-mb-1 text-[0.9rem] text-muted-foreground">{over}</p>}
      <h1
        className={cn(
          "font-medium tracking-tight text-balance",
          big ? "text-[2rem] leading-[1.2] sm:text-[2.6rem]" : "text-[1.4rem] leading-tight sm:text-[1.6rem]",
        )}
      >
        {children}
      </h1>
      {big && <Underline className="w-56 sm:w-72" />}
      {sub && <p className={big ? "pt-1 font-hand text-2xl leading-tight text-muted-foreground" : "text-muted-foreground"}>{sub}</p>}
    </div>
  )
}

/** Forgot / Shaky / Nailed it. Keys 1, 2, 3; Enter takes the suggested one. */
export function RatingButtons({
  preview,
  suggested,
  onRate,
  disabled,
}: {
  preview: Record<1 | 2 | 3, number>
  suggested: 1 | 2 | 3 | null
  onRate: (rating: 1 | 2 | 3) => void
  disabled?: boolean
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null
      if (el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || el?.isContentEditable || disabled) return
      if (e.key === "1" || e.key === "2" || e.key === "3") onRate(Number(e.key) as 1 | 2 | 3)
      if (e.key === "Enter" && suggested) onRate(suggested)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onRate, suggested, disabled])

  return (
    <div className="grid grid-cols-3 gap-2 pt-2">
      {RATINGS.map((r) => (
        <button
          key={r.value}
          type="button"
          disabled={disabled}
          onClick={() => onRate(r.value)}
          className="group flex flex-col items-center gap-1 rounded-lg py-2 disabled:opacity-50"
        >
          <span
            className={cn(
              "relative font-hand text-[1.9rem] leading-none whitespace-nowrap transition-colors",
              suggested === r.value ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
            )}
          >
            {suggested === r.value && <Circle />}
            {r.label.toLowerCase()}
          </span>
          <span className="text-xs text-muted-foreground">{days(preview[r.value])}</span>
        </button>
      ))}
    </div>
  )
}

/** A mic in a pen circle, with what to do beside it. What you said shows quietly under it. */
export function MicButton({ voice }: { voice: Voice }) {
  if (!voice.supported) return null
  return (
    <div className="grid gap-4 pt-10 pb-3 text-muted-foreground">
      <div className="flex items-center gap-5">
        <button
          type="button"
          onClick={voice.listening ? voice.stop : voice.start}
          aria-label={voice.listening ? "Stop" : "Talk"}
          className="relative grid size-[76px] shrink-0 place-items-center rounded-full text-foreground transition-transform active:scale-95"
        >
          <Circle className="inset-0 size-full" />
          {voice.listening && <span className="absolute inset-2 animate-ping rounded-full bg-foreground/15" />}
          {voice.listening ? <Square className="size-5" /> : <Mic className="size-7" strokeWidth={1.6} />}
        </button>
        <span aria-live="polite">{voice.listening ? "Listening… tap to stop" : voice.transcript ? "Tap to keep talking" : "Tap and answer out loud"}</span>
      </div>
      {voice.transcript && <p className="max-h-40 w-full overflow-y-auto leading-relaxed">{voice.transcript}</p>}
      {voice.error && (
        <p className="flex items-center gap-2 text-foreground">
          <MicOff className="size-4" /> {voice.error}
        </p>
      )}
    </div>
  )
}

/** The points an answer should hit, in pen boxes. Voice ticks them; tap to fix. */
export function Ticks({ items, ticked, onToggle }: { items: string[]; ticked: boolean[]; onToggle: (i: number) => void }) {
  return (
    <ul className="grid gap-1">
      {items.map((item, i) => (
        <li key={i}>
          <button
            type="button"
            onClick={() => onToggle(i)}
            aria-pressed={ticked[i]}
            className={cn("flex w-full items-start gap-3.5 py-2 text-left leading-relaxed", !ticked[i] && "text-muted-foreground")}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="mt-0.5 size-6 shrink-0">
              <path d="M3 4 C 9 2, 16 3, 21 3 C 22 9, 21 15, 21 21 C 15 22, 8 21, 3 21 C 2 15, 3 9, 3 4 Z" className="stroke-muted-foreground" strokeWidth="1.5" strokeLinecap="round" />
              {ticked[i] && <path d="M5 13 C 8 15, 9 17, 10 19 C 13 12, 16 8, 23 2" className="stroke-mark" strokeWidth="2.2" strokeLinecap="round" />}
            </svg>
            {item.replace(/\*\*/g, "")}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** A small round mark: green tick or red cross. */
export function Mark({ ok }: { ok: boolean }) {
  return (
    <span className={cn("grid size-[18px] shrink-0 place-items-center rounded-full text-white", ok ? "bg-good" : "bg-bad")}>
      {ok ? <Check className="size-[11px]" strokeWidth={3} /> : <X className="size-[11px]" strokeWidth={3} />}
    </span>
  )
}

/** Two-way switch, used on a phone to flip between the problem and your work. */
export function Seg<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div role="tablist" className={cn("grid grid-cols-2 gap-1 rounded-[11px] bg-accent p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-lg px-4 py-[7px] text-[0.92rem] font-semibold text-muted-foreground transition-colors",
            value === o.value && "bg-background text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08)]",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Read-only code with line numbers and no box around it. */
export function PlainCode({ code }: { code: string }) {
  return (
    <pre className="code-block code-lines overflow-x-auto font-mono text-[0.78rem] leading-[1.75] sm:text-[0.84rem]">
      <code dangerouslySetInnerHTML={{ __html: highlight(code) }} />
    </pre>
  )
}
