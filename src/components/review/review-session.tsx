"use client"

import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { ArrowRight } from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"
import { submitReviewAction } from "@/actions/review"
import { WithInfo } from "@/components/info"
import { DoneTitle, InkLine, OneThing, PenButton, QuietButton } from "@/components/kit"
import { celebrate } from "@/lib/celebrate"
import type { ReviewMode } from "@/db/schema"
import type { ReviewSession as Session } from "@/server/review"
import { ConceptReview } from "./concept-review"
import { ReviewScreen } from "./parts"
import { ProblemCard } from "./problem-card"

// Coding a problem happens only in Practice and Mock interview, so the daily review doesn't load it.
// The import is written out twice on purpose: Next only finds it inside dynamic().
const loadProblem = () => import("./problem-review")
const ProblemReview = dynamic(() => import("./problem-review").then((m) => m.ProblemReview))

export interface ReviewOutcome {
  rating: 1 | 2 | 3
  prompt: string
  score: number | null
  durationMs: number
  patternCorrect: boolean | null
  testsPassed: number | null
  testsTotal: number | null
}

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
  moreHref,
  home = false,
  welcomeBack = false,
}: {
  session: Session
  mode: ReviewMode
  round?: number
  /** Show a running clock (mock interviews). */
  timed?: boolean
  /** When nothing is due: how many notes come back tomorrow. */
  tomorrow?: number
  /** Daily: where "Keep going · 5 more min" leads. Without it, one more full round. */
  moreHref?: string
  /** The first question sits on Home, with the top bar and tabs. Opening the answer takes the whole screen. */
  home?: boolean
  /** Home, after two or more days away: a quiet "Welcome back!" over the question. */
  welcomeBack?: boolean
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
  const spent = useRef(0)
  const [took, setTook] = useState(0)
  // On Home: resting until you open the answer. Stopping puts the question you're on back, unanswered.
  const [resting, setResting] = useState(home)
  const [attempt, setAttempt] = useState(0)
  // This question is already on Home, so it doesn't slide in.
  const [still, setStill] = useState(home ? 0 : -1)
  function stop() {
    setResting(true)
    setAttempt((a) => a + 1)
    setStill(index)
    window.scrollTo({ top: 0 })
  }

  // Fetched at the start of the round, so a problem later in it opens at once.
  const codes = mode !== "daily" && session.items.some((i) => i.kind === "problem")
  useEffect(() => {
    if (codes) void loadProblem().catch(() => {})
  }, [codes])

  useEffect(() => {
    if (done && total > 0) celebrate()
  }, [done, total])

  function onDone(outcome: ReviewOutcome) {
    const current = session.items[index]
    setCounts((c) => ({ ...c, [outcome.rating]: c[outcome.rating] + 1 }))
    setIndex((i) => i + 1)
    spent.current += outcome.durationMs
    if (index + 1 === total) setTook(Math.max(1, Math.round(spent.current / 60000)))
    window.scrollTo({ top: 0 })
    submitReviewAction({ noteId: current.noteId, mode, ...outcome }).catch(() =>
      toast(`Couldn't save your answer for "${current.title}". It will come up again.`),
    )
  }

  if (total === 0) {
    return (
      <OneThing>
        <DoneTitle>All done!</DoneTitle>
        {tomorrow > 0 ? (
          <p className="text-muted-foreground">Next review: tomorrow.</p>
        ) : (
          <WithInfo about="reviews" info="New notes come back the day after you save them.">
            <p className="text-muted-foreground">Nothing to review today.</p>
          </WithInfo>
        )}
        <PenButton main wide href="/" className="mt-10">
          Back to Home
        </PenButton>
      </OneThing>
    )
  }

  if (done) {
    const n = counts[1] + counts[2] + counts[3]
    return (
      <OneThing>
        <DoneTitle>Done!</DoneTitle>
        <p className="text-muted-foreground">
          {mode === "mock" ? `Mock interview in ${clock}.` : `${n} ${n === 1 ? "note" : "notes"} in ${took} min.`}
          {mode !== "practice" && counts[1] > 0 && ` ${counts[1] === 1 ? "The one you forgot comes" : "The ones you forgot come"} back tomorrow.`}
        </p>
        <div className="mt-10 grid gap-2">
          {!home && (
            <PenButton main wide href="/">
              Back to Home
            </PenButton>
          )}
          {mode === "mock" && (
            <QuietButton href={`/mock?go=${session.items.some((i) => i.kind === "problem") ? "full" : "quick"}&round=${round + 1}`} className="mx-auto">
              Another mock
            </QuietButton>
          )}
          {mode === "daily" && session.remaining > 0 && (
            <QuietButton href={moreHref ?? `/review?round=${round + 1}`} strong={home} className={home ? undefined : "mx-auto"}>
              Keep going · {moreHref ? "5 more min" : `${session.remaining} more`}
              {home && <ArrowRight className="size-4" />}
            </QuietButton>
          )}
        </div>
      </OneThing>
    )
  }

  // Coding a problem is for Practice and Mock interview. The daily review says it out loud in short words.
  const problem = item.kind === "problem" && mode !== "daily"
  return (
    <ReviewScreen
      wide={problem}
      resting={resting}
      onStop={home ? stop : undefined}
      top={
        <>
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            {!problem && <InkLine at={index / total} />}
            {/* A problem puts its own step bar and clock here. */}
            <div ref={setSlot} className="contents" />
          </div>
          {timed && !problem && <span className="font-mono text-sm text-muted-foreground tabular-nums">{clock}</span>}
        </>
      }
    >
      <div key={`${item.noteId}-${attempt}`} className={cn("grid grid-cols-[minmax(0,1fr)] grid-rows-[1fr_auto]", index !== still && "enter-side", resting && welcomeBack && index === 0 && "grid-rows-[auto_1fr_auto]")}>
        {resting && welcomeBack && index === 0 && <p className="mx-auto w-full max-w-read px-6 pt-8 text-muted-foreground">Welcome back!</p>}
        {problem ? (
          <ProblemReview item={item} allPatterns={session.allPatterns} slot={slot} onDone={onDone} />
        ) : item.kind === "problem" && item.recall ? (
          <ProblemCard item={item} recall={item.recall} allPatterns={session.allPatterns} onReveal={home ? () => setResting(false) : undefined} onDone={onDone} />
        ) : (
          // A problem Claude hasn't filled the recall for yet: say its interview answer, ticked against its key points.
          <ConceptReview item={item} onReveal={home ? () => setResting(false) : undefined} onDone={onDone} />
        )}
      </div>
    </ReviewScreen>
  )
}
