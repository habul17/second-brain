"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { motion } from "motion/react"
import { X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { submitReviewAction } from "@/actions/review"
import { Button } from "@/components/ui/button"
import { Outline, Underline } from "@/components/scribbles"
import { celebrate } from "@/lib/celebrate"
import type { ReviewMode } from "@/db/schema"
import type { ReviewSession as Session } from "@/server/review"
import { ConceptReview } from "./concept-review"
import { penButton } from "./parts"
import { ProblemReview } from "./problem-review"

export interface ReviewOutcome {
  rating: 1 | 2 | 3
  prompt: string
  score: number | null
  durationMs: number
  patternCorrect: boolean | null
  testsPassed: number | null
  testsTotal: number | null
}

const LABEL = { 1: "Forgot", 2: "Shaky", 3: "Nailed it" } as const

function useElapsed(running: boolean) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!running) return
    const start = Date.now()
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(id)
  }, [running])
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

export function ReviewSession({
  session: initial,
  mode,
  round = 1,
  timed = false,
}: {
  session: Session
  mode: ReviewMode
  round?: number
  /** Show a running clock (mock interviews). */
  timed?: boolean
}) {
  // Saving an answer refreshes the page data (so the top bar count drops), which sends a new
  // session here. Keep the one we started with until the round ends.
  const [session] = useState(initial)
  const [index, setIndex] = useState(0)
  const [counts, setCounts] = useState({ 1: 0, 2: 0, 3: 0 })
  const total = session.items.length
  const item = session.items[index]
  const done = index >= total
  const clock = useElapsed(timed && !done)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    if (done && total > 0) celebrate()
  }, [done, total])

  function onDone(outcome: ReviewOutcome) {
    const current = session.items[index]
    setCounts((c) => ({ ...c, [outcome.rating]: c[outcome.rating] + 1 }))
    setIndex((i) => i + 1)
    window.scrollTo({ top: 0 })
    submitReviewAction({ noteId: current.noteId, mode, ...outcome }).catch(() =>
      toast(`Couldn't save your answer for "${current.title}". It will come up again.`),
    )
  }

  if (done) {
    const date = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
    return (
      <div className="mx-auto grid w-full max-w-[520px] gap-2 px-4 pt-16 sm:pt-28">
        <p className="text-muted-foreground">{date}</p>
        <h1 className="text-[2rem] leading-tight font-medium tracking-tight sm:text-[2.2rem]">
          {mode === "mock" ? `Mock interview done in ${clock}` : mode === "practice" ? "Practice done" : "Done for today"}
        </h1>
        <Underline className="w-52" />
        {/* One row per rating, counted in pen tally marks. */}
        <ul className="mt-8 grid">
          {([1, 2, 3] as const).map((r) => (
            <li key={r} className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-3 border-b py-2.5">
              <span className={cn("font-hand text-[1.7rem] leading-none", counts[r] === 0 && "text-muted-foreground")}>{LABEL[r].toLowerCase()}</span>
              <span role="img" className="flex flex-wrap gap-x-1 gap-y-1.5" aria-label={`${counts[r]}`}>
                {counts[r] === 0 ? (
                  <span className="text-muted-foreground">–</span>
                ) : (
                  Array.from({ length: counts[r] }, (_, i) => (
                    <svg key={i} viewBox="0 0 10 26" fill="none" aria-hidden="true" className={cn("h-6 w-2.5", i % 5 === 4 && "mr-2")}>
                      <path d="M5 2 C 4 10, 6 16, 5 24" className="stroke-mark" strokeWidth="2.2" strokeLinecap="round" />
                    </svg>
                  ))
                )}
              </span>
              <span className="text-xs text-muted-foreground">{r === 1 && counts[1] > 0 && mode !== "practice" ? "back tomorrow" : ""}</span>
            </li>
          ))}
        </ul>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/" className={cn(penButton, "w-auto")}>
            <Outline strong />
            Back home
          </Link>
          {mode === "mock" && (
            <Link href={`/mock?go=${session.items.some((i) => i.kind === "problem") ? "full" : "quick"}&round=${round + 1}`} className={cn(penButton, "w-auto font-medium")}>
              <Outline />
              Another mock
            </Link>
          )}
          {mode === "daily" && session.remaining > 0 && (
            <Link href={`/review?round=${round + 1}`} className={cn(penButton, "w-auto font-medium")}>
              <Outline />
              One more round ({session.remaining} due)
            </Link>
          )}
        </div>
      </div>
    )
  }

  const problem = item.kind === "problem"
  return (
    // data-focus hides the top bar; data-full lets the page use the whole width.
    <div data-focus data-full className="grid min-h-svh grid-rows-[auto_1fr]">
      <div className={cn("mx-auto flex w-full items-center gap-3.5 px-4 pt-5 sm:px-7", problem ? "max-w-[1120px]" : "max-w-[660px]")}>
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          {!problem && (
            // A pen line, inked in the accent as you go.
            <div className="relative h-3 flex-1" aria-hidden="true">
              {[false, true].map((done) => (
                <svg
                  key={String(done)}
                  viewBox="0 0 400 12"
                  preserveAspectRatio="none"
                  fill="none"
                  className={cn("absolute inset-0 size-full transition-[clip-path] duration-500", done ? "text-mark" : "text-border")}
                  style={done ? { clipPath: `inset(0 ${100 - (index / total) * 100}% 0 0)` } : undefined}
                >
                  <path d="M2 7 C 90 3, 200 9, 300 5 S 380 7, 398 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
              ))}
            </div>
          )}
          {/* A problem puts its own step bar and clock here. */}
          <div ref={setSlot} className="contents" />
        </div>
        {total > 1 && (
          <span className="font-hand text-[1.4rem] leading-none whitespace-nowrap text-muted-foreground">
            {index + 1} of {total}
          </span>
        )}
        {timed && !problem && <span className="font-mono text-sm text-muted-foreground tabular-nums">{clock}</span>}
        <Button asChild variant="ghost" size="icon" aria-label="Stop for now" title="Stop for now. Every answer so far is saved.">
          <Link href="/">
            <X />
          </Link>
        </Button>
      </div>

      <motion.div
        key={item.noteId}
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.22 }}
        className="grid grid-rows-[1fr_auto]"
      >
        {problem ? (
          <ProblemReview item={item} allPatterns={session.allPatterns} slot={slot} onDone={onDone} />
        ) : (
          <ConceptReview item={item} onDone={onDone} />
        )}
      </motion.div>
    </div>
  )
}
