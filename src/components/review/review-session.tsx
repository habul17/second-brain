"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { motion } from "motion/react"
import { X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { submitReviewAction } from "@/actions/review"
import { Rays } from "@/components/rays"
import { Outline } from "@/components/scribbles"
import { celebrate } from "@/lib/celebrate"
import type { ReviewMode } from "@/db/schema"
import type { ReviewSession as Session } from "@/server/review"
import { ConceptReview } from "./concept-review"
import { penButton } from "./parts"
import { ProblemCard } from "./problem-card"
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

const quiet = "flex h-12 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"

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
  tomorrow = 0,
}: {
  session: Session
  mode: ReviewMode
  round?: number
  /** Show a running clock (mock interviews). */
  timed?: boolean
  /** When nothing is due: how many notes come back tomorrow. */
  tomorrow?: number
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
  const started = useRef(0)
  const [took, setTook] = useState(0)

  useEffect(() => {
    started.current = Date.now()
  }, [])

  useEffect(() => {
    if (done && total > 0) celebrate()
  }, [done, total])

  function onDone(outcome: ReviewOutcome) {
    const current = session.items[index]
    setCounts((c) => ({ ...c, [outcome.rating]: c[outcome.rating] + 1 }))
    setIndex((i) => i + 1)
    if (index + 1 === total) setTook(Math.max(1, Math.round((Date.now() - started.current) / 60000)))
    window.scrollTo({ top: 0 })
    submitReviewAction({ noteId: current.noteId, mode, ...outcome }).catch(() =>
      toast(`Couldn't save your answer for "${current.title}". It will come up again.`),
    )
  }

  if (total === 0) {
    return (
      <div className="mx-auto flex min-h-[calc(100svh-13rem)] w-full max-w-md flex-col justify-center gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-[28px] leading-tight font-medium tracking-tight">All done!</h1>
          <Rays className="mb-7 h-6 w-12" />
        </div>
        <p className="text-muted-foreground">{tomorrow > 0 ? "Next review: tomorrow." : "New notes come back the day after you save them."}</p>
        <Link href="/" className={cn(penButton, "mt-10")}>
          <Outline strong />
          Back to Home
        </Link>
      </div>
    )
  }

  if (done) {
    const n = counts[1] + counts[2] + counts[3]
    return (
      <div className="mx-auto flex min-h-[calc(100svh-13rem)] w-full max-w-md flex-col justify-center gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-[28px] leading-tight font-medium tracking-tight">Done!</h1>
          <Rays className="mb-7 h-6 w-12" />
        </div>
        <p className="text-muted-foreground">
          {mode === "mock" ? `Mock interview in ${clock}.` : `${n} ${n === 1 ? "note" : "notes"} in ${took} min.`}
          {mode !== "practice" && counts[1] > 0 && ` ${counts[1] === 1 ? "The one you forgot comes" : "The ones you forgot come"} back tomorrow.`}
        </p>
        <div className="mt-10 grid gap-2">
          <Link href="/" className={penButton}>
            <Outline strong />
            Back to Home
          </Link>
          {mode === "mock" && (
            <Link href={`/mock?go=${session.items.some((i) => i.kind === "problem") ? "full" : "quick"}&round=${round + 1}`} className={quiet}>
              Another mock
            </Link>
          )}
          {mode === "daily" && session.remaining > 0 && (
            <Link href={`/review?round=${round + 1}`} className={quiet}>
              Keep going · {session.remaining} more
            </Link>
          )}
        </div>
      </div>
    )
  }

  // Coding a problem is for Practice and Mock interview. The daily review says it out loud in short words.
  const problem = item.kind === "problem" && mode !== "daily"
  return (
    // data-focus hides the top bar; data-full lets the page use the whole width.
    <div data-focus data-full className="grid min-h-svh grid-rows-[auto_1fr]">
      <div className={cn("mx-auto flex h-16 w-full items-center gap-3 px-6 pt-4 sm:px-7", problem ? "max-w-[1120px]" : "max-w-[660px]")}>
        {/* Every answer so far is saved, so stopping loses nothing. */}
        <Link href="/" aria-label="Stop for now" title="Stop for now" className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground">
          <X className="size-5" />
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          {!problem && (
            // A pen line, inked in as you go. No numbers.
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
        {timed && !problem && <span className="font-mono text-sm text-muted-foreground tabular-nums">{clock}</span>}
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
        ) : item.kind === "problem" && item.recall ? (
          <ProblemCard item={item} recall={item.recall} allPatterns={session.allPatterns} onDone={onDone} />
        ) : (
          // A problem Claude hasn't filled the recall for yet: say its interview answer, ticked against its key points.
          <ConceptReview item={item} onDone={onDone} />
        )}
      </motion.div>
    </div>
  )
}
