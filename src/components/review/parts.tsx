"use client"

import { useEffect, useRef, useState, type MouseEventHandler, type ReactNode } from "react"
import { Check, Mic, MicOff, Square, X } from "lucide-react"
import { cn } from "cn"
import { Info } from "@/components/info"
import { IconButton, PageTitle } from "@/components/kit"
import { Circle } from "@/components/scribbles"
import { isScreenKey } from "@/lib/screen-key"
import type { useSpeechRecognition } from "@/lib/speech-recognition"

type Voice = ReturnType<typeof useSpeechRecognition>

const RATINGS = [
  { value: 1, label: "Forgot" },
  { value: 2, label: "Shaky" },
  { value: 3, label: "Nailed it" },
] as const

function days(n: number) {
  return n <= 1 ? "tomorrow" : n < 45 ? `in ${n} days` : `in ${Math.round(n / 30)} months`
}

/** Runs `then` once, the first time `active` is true. */
export function useOnce(active: boolean, then?: () => void) {
  const ran = useRef(false)
  useEffect(() => {
    if (!active || ran.current) return
    ran.current = true
    then?.()
  }, [active, then])
}

/** Tapping empty space turns this on, and off again. Buttons, links and pop-ups keep their own taps. */
export function useTapAnywhere() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    // On <main>, not the document: iPhones only send taps on plain text to a listener inside the page.
    const main = document.querySelector("main")
    if (!main) return
    // This tap only closes an open "i".
    let closing = false
    const down = () => {
      closing = !!document.querySelector("[role=dialog]")
    }
    const click = (e: MouseEvent) => {
      if (closing || (e.target as HTMLElement).closest("button, a, input, textarea, [role=dialog]") || window.getSelection()?.toString()) return
      setOn((v) => !v)
    }
    document.addEventListener("pointerdown", down, true)
    main.addEventListener("click", click)
    return () => {
      document.removeEventListener("pointerdown", down, true)
      main.removeEventListener("click", click)
    }
  }, [])
  return on
}

/** "Stuck?" and "In my head": out of sight until you tap empty space (or reach them with Tab). Their room is kept, so nothing moves. */
export function QuietChoices({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex min-h-14 items-center justify-between transition-opacity duration-150", !show && "pointer-events-none opacity-0 has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100")}>
      {children}
    </div>
  )
}

/**
 * A review takes the whole screen: the way out on the left (every answer so far is saved, so stopping loses nothing),
 * then how far along you are.
 * `resting` (Home, until you open the answer): the top bar and tabs stay, so nothing moves while you talk.
 * `onStop` replaces the way out when the review is already on Home.
 */
export function ReviewScreen({ top, wide = false, resting = false, onStop, children }: { top: ReactNode; wide?: boolean; resting?: boolean; onStop?: () => void; children: ReactNode }) {
  return (
    // data-focus hides the top bar and tabs; data-full lets the page use the whole width.
    // overflow-x-clip: the next card comes in from the right, and the page must not get wider for it.
    // Resting: the height left between the top bar (4rem) and, on a phone, the tabs (4rem).
    <div
      data-focus={resting ? undefined : true}
      data-full
      className={cn(
        "grid overflow-x-clip grid-cols-[minmax(0,1fr)]",
        resting ? "min-h-[calc(100svh-4rem)] max-sm:pb-[calc(3.5rem+max(0.5rem,env(safe-area-inset-bottom)))]" : "min-h-svh grid-rows-[auto_1fr]",
      )}
    >
      {!resting && (
        <div className={cn("mx-auto flex h-16 w-full items-center gap-3 px-6 pt-4", wide ? "max-w-6xl" : "max-w-read")}>
          <IconButton {...(onStop ? { onClick: onStop } : { href: "/" })} label="Stop for now" title="Stop for now" edge="start">
            <X />
          </IconButton>
          {top}
        </div>
      )}
      {children}
    </div>
  )
}

/** The page under the progress bar: just the words, centred. Problems go wide on a laptop. */
export function Stage({ children, wide = false, fill = false }: { children: ReactNode; wide?: boolean; fill?: boolean }) {
  return (
    // `fill`: a column the height of the screen, so a mic can sit at the bottom (mt-auto).
    <div className={cn("mx-auto w-full gap-7 px-6 pt-7 pb-10", fill ? "flex flex-col" : "grid grid-cols-[minmax(0,1fr)] content-start", wide ? "max-w-6xl" : "max-w-read")}>
      {children}
    </div>
  )
}

/** The one thing to do next, pinned to the bottom of the screen. */
export function Dock({ children, className, wide = false, onClickCapture }: { children: ReactNode; className?: string; wide?: boolean; onClickCapture?: MouseEventHandler }) {
  return (
    <div onClickCapture={onClickCapture} className={cn(
        "sticky bottom-0 z-10 bg-background pt-3.5 pb-[max(1.125rem,env(safe-area-inset-bottom))]",
        // On Home, until you open the answer, it sits on top of the tabs.
        "max-sm:[main:not(:has([data-focus]))_&]:bottom-[calc(3.5rem+max(0.5rem,env(safe-area-inset-bottom)))] max-sm:[main:not(:has([data-focus]))_&]:pb-3",
        className,
      )}>
      <div className={cn("mx-auto grid w-full gap-2 px-6", wide ? "max-w-6xl sm:justify-items-end" : "max-w-read")}>{children}</div>
    </div>
  )
}

/** The question. Plain and big; `sub` is a quiet line under it (no handwriting). */
export function Heading({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="grid gap-3 pt-6 sm:pt-10">
      <PageTitle>{children}</PageTitle>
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
      if (disabled || !isScreenKey(e)) return
      if (e.key === "1" || e.key === "2" || e.key === "3") onRate(Number(e.key) as 1 | 2 | 3)
      if (e.key === "Enter" && suggested) onRate(suggested)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onRate, suggested, disabled])

  return (
    <div className="grid w-full grid-cols-3 gap-3 sm:w-auto sm:min-w-md">
      {RATINGS.map((r) => (
        // The suggested one gets a hand-drawn oval around the word; the others are plain grey words.
        <button
          key={r.value}
          type="button"
          disabled={disabled}
          onClick={() => onRate(r.value)}
          className="group press flex min-h-20 flex-col items-center justify-center gap-2.5 rounded-lg disabled:opacity-60"
        >
          <span className={cn("relative px-1.5 py-1 text-lg font-medium whitespace-nowrap transition-colors", suggested === r.value ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")}>
            {suggested === r.value && <Circle />}
            {labels?.[r.value - 1] ?? r.label}
          </span>
          {preview && <span className="text-sm text-muted-foreground">{days(preview[r.value])}</span>}
        </button>
      ))}
    </div>
  )
}

/** The big mic in a pen circle, with what a tap does under it (`info`: what to say, behind an "i"). It steps back to a grey pen once you've spoken. */
export function MicButton({ voice, info, className }: { voice: Voice; info?: string; className?: string }) {
  if (!voice.supported) return null
  const spoken = !voice.listening && voice.transcript.length > 0
  return (
    <div className={cn("grid justify-items-center gap-4 pt-10 pb-4", className)}>
      <button
        type="button"
        onClick={voice.listening ? voice.stop : voice.start}
        aria-label={voice.listening ? "Stop" : "Answer out loud"}
        className="press relative grid size-24 place-items-center rounded-full"
      >
        <Circle className={cn("inset-0 size-full", spoken && "text-muted-foreground/70")} />
        {voice.listening && <span className="absolute inset-3 animate-ping rounded-full bg-foreground/10" />}
        {voice.listening ? <Square className="size-6" /> : <Mic className="size-8" strokeWidth={1.6} />}
      </button>
      <div className="flex items-center">
        <span aria-live="polite" className="text-sm text-muted-foreground">
          {voice.listening ? "Listening… tap to stop" : spoken ? "Tap to say more" : "Answer out loud"}
        </span>
        {info && <Info about="what to say">{info}</Info>}
      </div>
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
      {ok ? <Check className="size-3" strokeWidth={3} /> : <X className="size-3" strokeWidth={3} />}
    </span>
  )
}
