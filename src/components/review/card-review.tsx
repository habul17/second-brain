"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { cn } from "cn"
import { answerCardAction, undoAnswerAction, updateCardAction } from "@/actions/cards"
import { CardForm } from "@/components/pages/cards-view"
import { askToInstall, takeAddToHome } from "@/components/pwa"
import { MathText } from "@/components/formula"
import { useUserId } from "@/components/user-id"
import { WithInfo } from "@/components/info"
import { DoneTitle, InkLine, OneThing, PageTitle, PenButton, QuietButton } from "@/components/kit"
import { celebrate } from "@/lib/celebrate"
import type { DueCard } from "@/server/cards"
import { Dock, RatingButtons, ReviewScreen, Stage } from "./parts"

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
      <QuietButton href={moreHref ?? `/review?more&round=${round + 1}`} className="mx-auto">
        Keep going · {remaining} more
      </QuietButton>
    )
    return (
      <OneThing>
        <DoneTitle>{total ? "Done!" : "All done!"}</DoneTitle>
        {!total && !emptyNote && tomorrow === 0 ? (
          <WithInfo about="reviews" info="New cards come back the day after you make them.">
            <p className="text-muted-foreground">Nothing to review today.</p>
          </WithInfo>
        ) : (
          <p className="text-muted-foreground">
            {total
              ? `${total} ${total === 1 ? "card" : "cards"} in ${took} min.${forgot ? ` ${forgot === 1 ? "The one you forgot comes" : "The ones you forgot come"} back tomorrow.` : ""}`
              : (emptyNote ?? "Next review: tomorrow.")}
          </p>
        )}
        {line && <p className="text-muted-foreground">{line}</p>}
        <div className="mt-10 grid gap-2">
          <PenButton main wide href="/">
            Back to Home
          </PenButton>
          {keepGoing}
          {addToHome === "steps" && <p className="py-3 text-center text-muted-foreground">Tap Share, then Add to Home Screen.</p>}
          {(addToHome === "prompt" || addToHome === "iphone") && (
            <QuietButton
              className="mx-auto"
              onClick={() => {
                if (addToHome === "iphone") return setAddToHome("steps")
                setAddToHome(null)
                void askToInstall()
              }}
            >
              Add to Home Screen
            </QuietButton>
          )}
          {/* The round's last answer can be taken back too. */}
          {canUndo && (
            <QuietButton onClick={() => void undo()} disabled={undoing} className="mx-auto">
              Undo last answer
            </QuietButton>
          )}
        </div>
      </OneThing>
    )
  }

  return (
    <ReviewScreen
      top={
        <>
          <InkLine at={index / total} />
          {/* Takes back the last answer. Its place stays, so the pen line doesn't jump. */}
          <QuietButton onClick={() => void undo()} disabled={!canUndo || undoing} aria-hidden={!canUndo} tabIndex={canUndo ? 0 : -1} className={cn(!canUndo && "invisible")}>
            Undo
          </QuietButton>
        </>
      }
    >
      <div key={card.id} className="enter-side grid grid-cols-[minmax(0,1fr)] grid-rows-[1fr_auto]">
        <Stage>
          {/* The page's name, small, so a short question still makes sense. */}
          <div className="grid gap-3 pt-6 sm:pt-10">
            {/* Opens the page the card came from. Every answer so far is saved. */}
            <Link href={`/p/${card.pageId}`} className="-my-3 justify-self-start truncate py-3 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {card.pageTitle}
            </Link>
            {!fixing && (
              <PageTitle className="whitespace-pre-wrap">
                <MathText>{card.front}</MathText>
              </PageTitle>
            )}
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
              <div className="enter-up grid gap-4 border-t pt-7">
                <p className="text-lg leading-relaxed whitespace-pre-wrap"><MathText>{card.back}</MathText></p>
                <QuietButton onClick={() => setFixing(true)}>
                  Fix this card
                </QuietButton>
              </div>
            )
          )}
        </Stage>
        <Dock>
          {shown ? (
            <RatingButtons labels={LABELS} suggested={3} onRate={rate} disabled={fixing} />
          ) : (
            <PenButton main wide="phone" onClick={() => setShown(true)}>
              Show answer
            </PenButton>
          )}
        </Dock>
      </div>
    </ReviewScreen>
  )
}
