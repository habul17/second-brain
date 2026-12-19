"use client"

import { useEffect, type ReactNode } from "react"
import { highlight } from "sugar-high"
import { Check, Mic, MicOff, Square, X } from "lucide-react"
import { cn } from "cn"
import { Circle } from "@/components/scribbles"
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
export function Stage({ children, wide = false, fill = false }: { children: ReactNode; wide?: boolean; fill?: boolean }) {
  return (
    // `fill`: a column the height of the screen, so a mic can sit at the bottom (mt-auto).
    <div className={cn("mx-auto w-full gap-7 px-6 pt-7 pb-10 sm:px-7", fill ? "flex flex-col" : "grid grid-cols-[minmax(0,1fr)] content-start", wide ? "max-w-[1120px]" : "max-w-[660px]")}>
      {children}
    </div>
  )
}

/** The one thing to do next, pinned to the bottom of the screen. */
export function Dock({ children, className, wide = false }: { children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className={cn("sticky bottom-0 z-10 bg-background px-6 pt-3.5 pb-[max(1.125rem,env(safe-area-inset-bottom))] sm:px-7", className)}>
      <div className={cn("mx-auto grid w-full gap-2", wide ? "max-w-[1064px] sm:justify-items-end" : "max-w-[604px]")}>{children}</div>
    </div>
  )
}

/** The main button on a review screen: put an <Outline strong /> inside it. Full width on a phone. */
export const penButton =
  "group relative inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-lg px-6 text-base font-medium transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98] disabled:opacity-60 sm:w-fit sm:min-w-64"

/** The question. Plain and big; `sub` is a quiet line under it (no handwriting). */
export function Heading({ children, sub }: { children: ReactNode; sub?: ReactNode; over?: ReactNode; big?: boolean }) {
  return (
    <div className="grid gap-3 pt-6 sm:pt-10">
      <h1 className="text-[28px] leading-tight font-medium tracking-tight text-balance sm:text-[2rem]">{children}</h1>
      {sub && <p className="text-muted-foreground">{sub}</p>}
    </div>
  )
}

/**
 * Forgot / Shaky / Nailed it, as pen boxes; the suggested one has the white pen. Keys 1, 2, 3; Enter takes the suggested one.
 * `labels` renames them (cards say "Got it"); without `preview` there's no "in 3 days" line.
 */
export function RatingButtons({
  preview,
  labels,
  suggested,
  onRate,
  disabled,
}: {
  preview?: Record<1 | 2 | 3, number>
  labels?: [string, string, string]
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
    <div className="grid w-full grid-cols-3 gap-3 sm:w-auto sm:min-w-[420px]">
      {RATINGS.map((r) => (
        // The suggested one gets a hand-drawn oval around the word; the others are plain grey words.
        <button
          key={r.value}
          type="button"
          disabled={disabled}
          onClick={() => onRate(r.value)}
          className="group flex min-h-20 flex-col items-center justify-center gap-2.5 rounded-lg transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <span className={cn("relative px-1.5 py-1 text-lg font-medium whitespace-nowrap transition-colors", suggested === r.value ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")}>
            {suggested === r.value && <Circle />}
            {labels?.[r.value - 1] ?? r.label}
          </span>
          {preview && <span className="text-xs text-muted-foreground">{days(preview[r.value])}</span>}
        </button>
      ))}
    </div>
  )
}

/** The big mic in a pen circle, with what a tap does under it. It steps back to a grey pen once you've spoken. */
export function MicButton({ voice, className }: { voice: Voice; className?: string }) {
  if (!voice.supported) return null
  const spoken = !voice.listening && voice.transcript.length > 0
  return (
    <div className={cn("grid justify-items-center gap-4 pt-10 pb-4", className)}>
      <button
        type="button"
        onClick={voice.listening ? voice.stop : voice.start}
        aria-label={voice.listening ? "Stop" : "Answer out loud"}
        className="relative grid size-24 place-items-center rounded-full transition-transform active:scale-95"
      >
        <Circle className={cn("inset-0 size-full", spoken && "text-muted-foreground/70")} />
        {voice.listening && <span className="absolute inset-3 animate-ping rounded-full bg-foreground/10" />}
        {voice.listening ? <Square className="size-6" /> : <Mic className="size-8" strokeWidth={1.6} />}
      </button>
      <span aria-live="polite" className="text-sm text-muted-foreground">
        {voice.listening ? "Listening… tap to stop" : spoken ? "Tap to say more" : "Answer out loud"}
      </span>
      {voice.error && (
        <p className="flex items-center gap-2 text-sm">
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
