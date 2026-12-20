"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { motion } from "motion/react"
import { X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { answerCardAction, undoAnswerAction, updateCardAction } from "@/actions/cards"
import { CardForm } from "@/components/pages/cards-view"
import { askToInstall, takeAddToHome } from "@/components/pwa"
import { MathText } from "@/components/formula"
import { useUserId } from "@/components/user-id"
import { Rays } from "@/components/rays"
import { Outline } from "@/components/scribbles"
import { celebrate } from "@/lib/celebrate"
import type { DueCard } from "@/server/cards"
import { Dock, penButton, RatingButtons, Stage } from "./parts"

const quiet = "flex h-12 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
const LABELS: [string, string, string] = ["Forgot", "Shaky", "Got it"]

/** Today's cards: the question, Show answer, then Forgot / Shaky / Got it. Each answer saves at once, so X never loses anything. */
export type ReviewProgress = { streak: number; reviewedToday: boolean; lastSaved: string | null; week: number | null }

/** One quiet line for "Done!": a saver that kept your streak (once), days in a row, and from week 2 how much you remembered. */
function progressLine(p: ReviewProgress | undefined, answered: boolean, saverNews: boolean) {
  if (!p) return null
  const streak = p.streak + (answered && !p.reviewedToday ? 1 : 0)
  const parts: string[] = []
  if (saverNews) parts.push("A saver kept your streak")
  if (streak >= 2) parts.push(`${streak} days in a row`)
  if (p.week !== null && parts.length < 2) parts.push(`${p.week}% remembered this week`)
  return parts.length ? parts.join(" · ") : null
}

export function CardReview({
  items: initial,
  remaining,
  tomorrow,
  round,
  progress,
  moreHref,
  emptyNote,
}: {
  items: DueCard[]
  remaining: number
  tomorrow: number
  round: number
  progress?: ReviewProgress
  /** Where "Keep going" leads (a folder's next round); the daily one by default. */
  moreHref?: string
  /** What "All done!" says when there was nothing to review. */
  emptyNote?: string
}) {
  // Keep the cards we started with, even if the page data refreshes mid-round. ("Fix" changes one in place.)
  const [items, setItems] = useState(initial)
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [forgot, setForgot] = useState(0)
  const [took, setTook] = useState(0)
  const [fixing, setFixing] = useState(false)
  // The last answer, so Undo can take it back. Its save may still be on its way.
  const last = useRef<{ index: number; rating: 1 | 2 | 3; saved: Promise<Awaited<ReturnType<typeof answerCardAction>> | null> } | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const [undoing, setUndoing] = useState(false)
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

  // A card with a formula: load the formula drawer now, so the card doesn't jump when it's shown.
  const hasFormula = items.some((c) => c.front.includes("$") || c.back.includes("$"))
  useEffect(() => {
    if (hasFormula) void import("@/components/katex-render")
  }, [hasFormula])

  // "A saver kept your streak" shows once per saved day, on the "Done!" after the round (kept per account).
  const userId = useUserId()
  const [saverNews, setSaverNews] = useState(false)
  // Once ever, after a review: keep the app one tap away on the Home Screen.
  const [addToHome, setAddToHome] = useState<"prompt" | "iphone" | "steps" | null>(null)
  function checkSaverNews() {
    const saved = progress?.lastSaved
    if (!saved || !userId) return
    try {
      localStorage.removeItem("saver-seen")
      const seenKey = `saver-seen:${userId}`
      if (localStorage.getItem(seenKey) === saved) return
      localStorage.setItem(seenKey, saved)
      setSaverNews(true)
    } catch {}
  }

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
    if (index + 1 === total) {
      setTook(Math.max(1, Math.round((Date.now() - started.current) / 60000)))
      checkSaverNews()
      // Never more than 3 choices on "Done!": not while "Keep going" shows (it comes on a later Done).
      if (remaining === 0) setAddToHome(takeAddToHome())
    }
    setIndex((i) => i + 1)
    setShown(false)
    cardStart.current = Date.now()
    setFixing(false)
    window.scrollTo({ top: 0 })
    const saved = answerCardAction(current.id, rating, ms).catch(() => {
      toast("Couldn't save that answer. The card will come up again.")
      return null
    })
    last.current = { index, rating, saved }
    setCanUndo(true)
  }

  /** Back to the last card, answer showing, with its old schedule. Only the last answer, once. */
  async function undo() {
    const l = last.current
    if (!l || undoing) return
    setUndoing(true)
    const result = await l.saved
    // An answer that never saved has nothing to take back.
    const ok = result ? await undoAnswerAction(result.reviewId, result.before).catch(() => false) : true
    setUndoing(false)
    last.current = null
    setCanUndo(false)
    if (!ok) return void toast("That answer can't be undone now.")
    if (l.rating === 1) setForgot((n) => Math.max(0, n - 1))
    setIndex(l.index)
    setShown(true)
    cardStart.current = Date.now()
  }

  if (total === 0 || done) {
    const line = progressLine(progress, total > 0, saverNews)
    const keepGoing = remaining > 0 && (
      <Link href={moreHref ?? `/review?more&round=${round + 1}`} className={quiet}>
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
            : emptyNote
              ? emptyNote
              : tomorrow > 0
              ? "Next review: tomorrow."
              : "New cards come back the day after you make them."}
        </p>
        {line && <p className="text-muted-foreground">{line}</p>}
        <div className="mt-10 grid gap-2">
          <Link href="/" className={penButton}>
            <Outline strong />
            Back to Home
          </Link>
          {keepGoing}
          {addToHome === "steps" && <p className="py-3 text-center text-muted-foreground">Tap Share, then Add to Home Screen.</p>}
          {(addToHome === "prompt" || addToHome === "iphone") && (
            <button
              type="button"
              className={quiet}
              onClick={() => {
                if (addToHome === "iphone") return setAddToHome("steps")
                setAddToHome(null)
                void askToInstall()
              }}
            >
              Add to Home Screen
            </button>
          )}
          {/* The round's last answer can be taken back too. */}
          {canUndo && (
            <button type="button" onClick={() => void undo()} disabled={undoing} className={quiet}>
              Undo last answer
            </button>
          )}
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
        {/* Takes back the last answer. Its place stays, so the pen line doesn't jump. */}
        <button
          type="button"
          onClick={() => void undo()}
          disabled={!canUndo || undoing}
          aria-hidden={!canUndo}
          tabIndex={canUndo ? 0 : -1}
          className={cn("-mr-2 h-11 shrink-0 rounded-lg px-2 text-muted-foreground transition-colors hover:text-foreground", !canUndo && "invisible")}
        >
          Undo
        </button>
      </div>

      <motion.div key={card.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22 }} className="grid grid-rows-[1fr_auto]">
        <Stage>
          {/* The page's name, small, so a short question still makes sense. */}
          <div className="grid gap-3 pt-6 sm:pt-10">
            {/* Opens the page the card came from. Every answer so far is saved. */}
            <Link href={`/p/${card.pageId}`} className="justify-self-start truncate text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {card.pageTitle}
            </Link>
            {!fixing && <h1 className="text-[28px] leading-tight font-medium tracking-tight text-balance whitespace-pre-wrap sm:text-[2rem]"><MathText>{card.front}</MathText></h1>}
          </div>
          {fixing ? (
            <CardForm
              initial={card}
              submitLabel="Save"
              autoFocus
              onCancel={() => setFixing(false)}
              onSubmit={async (input) => {
                const res = await updateCardAction(card.id, input)
                if (!res.ok) return res.error
                setItems((all) => all.map((c, i) => (i === index ? { ...c, front: res.card.front, back: res.card.back } : c)))
                setFixing(false)
              }}
            />
          ) : (
            shown && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="grid gap-4 border-t pt-7">
                <p className="text-lg leading-relaxed whitespace-pre-wrap"><MathText>{card.back}</MathText></p>
                <button type="button" onClick={() => setFixing(true)} className="-ml-2 h-11 justify-self-start rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
                  Fix this card
                </button>
              </motion.div>
            )
          )}
        </Stage>
        <Dock>
          {shown ? (
            <RatingButtons labels={LABELS} suggested={3} onRate={rate} disabled={fixing} />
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
