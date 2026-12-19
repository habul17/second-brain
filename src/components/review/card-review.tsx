"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { motion } from "motion/react"
import { X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { answerCardAction } from "@/actions/cards"
import { Rays } from "@/components/rays"
import { Outline } from "@/components/scribbles"
import { celebrate } from "@/lib/celebrate"
import type { DueCard } from "@/server/cards"
import { Dock, penButton, RatingButtons, Stage } from "./parts"

const quiet = "flex h-12 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
const LABELS: [string, string, string] = ["Forgot", "Shaky", "Got it"]

/** Today's cards: the question, Show answer, then Forgot / Shaky / Got it. Each answer saves at once, so X never loses anything. */
export function CardReview({ items: initial, remaining, tomorrow, round }: { items: DueCard[]; remaining: number; tomorrow: number; round: number }) {
  // Keep the cards we started with, even if the page data refreshes mid-round.
  const [items] = useState(initial)
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [forgot, setForgot] = useState(0)
  const [took, setTook] = useState(0)
  const started = useRef(0)
  const cardStart = useRef(0)
  const total = items.length
  const card = items[index]
  const done = index >= total

  useEffect(() => {
    started.current = Date.now()
    cardStart.current = Date.now()
  }, [])

  useEffect(() => {
    if (done && total > 0) celebrate()
  }, [done, total])

  // Space or Enter shows the answer (the rating buttons take 1, 2, 3 and Enter after that).
  useEffect(() => {
    if (done || shown) return
    function onKey(e: KeyboardEvent) {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault()
        setShown(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [done, shown])

  function rate(rating: 1 | 2 | 3) {
    const current = items[index]
    const ms = Date.now() - cardStart.current
    if (rating === 1) setForgot((n) => n + 1)
    if (index + 1 === total) setTook(Math.max(1, Math.round((Date.now() - started.current) / 60000)))
    setIndex((i) => i + 1)
    setShown(false)
    cardStart.current = Date.now()
    window.scrollTo({ top: 0 })
    answerCardAction(current.id, rating, ms).catch(() => toast("Couldn't save that answer. The card will come up again."))
  }

  if (total === 0 || done) {
    const keepGoing = remaining > 0 && (
      <Link href={`/review?more&round=${round + 1}`} className={quiet}>
        Keep going · {remaining} more
      </Link>
    )
    return (
      <div className="mx-auto flex min-h-[calc(100svh-13rem)] w-full max-w-md flex-col justify-center gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-[28px] leading-tight font-medium tracking-tight">{total ? "Done!" : "All done!"}</h1>
          <Rays className="mb-7 h-6 w-12" />
        </div>
        <p className="text-muted-foreground">
          {total
            ? `${total} ${total === 1 ? "card" : "cards"} in ${took} min.${forgot ? ` ${forgot === 1 ? "The one you forgot comes" : "The ones you forgot come"} back tomorrow.` : ""}`
            : tomorrow > 0
              ? "Next review: tomorrow."
              : "New cards come back the day after you make them."}
        </p>
        <div className="mt-10 grid gap-2">
          <Link href="/" className={penButton}>
            <Outline strong />
            Back to Home
          </Link>
          {keepGoing}
        </div>
      </div>
    )
  }

  return (
    // data-focus hides the top bar and tabs; data-full lets the page set its own width.
    <div data-focus data-full className="grid min-h-svh grid-rows-[auto_1fr]">
      <div className="mx-auto flex h-16 w-full max-w-[660px] items-center gap-3 px-6 pt-4 sm:px-7">
        {/* Every answer so far is saved, so stopping loses nothing. */}
        <Link href="/" aria-label="Stop for now" title="Stop for now" className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground">
          <X className="size-5" />
        </Link>
        {/* A pen line, inked in as you go. No numbers. */}
        <div className="relative h-3 flex-1" aria-hidden="true">
          {[false, true].map((ink) => (
            <svg
              key={String(ink)}
              viewBox="0 0 400 12"
              preserveAspectRatio="none"
              fill="none"
              className={cn("absolute inset-0 size-full transition-[clip-path] duration-500", ink ? "text-mark" : "text-border")}
              style={ink ? { clipPath: `inset(0 ${100 - (index / total) * 100}% 0 0)` } : undefined}
            >
              <path d="M2 7 C 90 3, 200 9, 300 5 S 380 7, 398 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          ))}
        </div>
      </div>

      <motion.div key={card.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22 }} className="grid grid-rows-[1fr_auto]">
        <Stage>
          {/* The page's name, small, so a short question still makes sense. */}
          <div className="grid gap-3 pt-6 sm:pt-10">
            <p className="truncate text-sm text-muted-foreground">{card.pageTitle}</p>
            <h1 className="text-[28px] leading-tight font-medium tracking-tight text-balance whitespace-pre-wrap sm:text-[2rem]">{card.front}</h1>
          </div>
          {shown && (
            <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="border-t pt-7 text-lg leading-relaxed whitespace-pre-wrap">
              {card.back}
            </motion.p>
          )}
        </Stage>
        <Dock>
          {shown ? (
            <RatingButtons labels={LABELS} suggested={3} onRate={rate} />
          ) : (
            <button type="button" onClick={() => setShown(true)} className={penButton}>
              <Outline strong />
              Show answer
            </button>
          )}
        </Dock>
      </motion.div>
    </div>
  )
}
