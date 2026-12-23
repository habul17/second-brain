"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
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
import { isScreenKey } from "@/lib/screen-key"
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

/** How far each round got, so the browser's Back button leads to the same card and not to the first one again. */
const places = new WeakMap<DueCard[], { index: number; forgot: number; took: number }>()

export function CardReview({
  items: initial,
  remaining,
  next = null,
  round,
  progress,
  moreHref,
  emptyNote,
}: {
  items: DueCard[]
  remaining: number
  /** The day of the next review ("tomorrow", "Friday"), if there is one. */
  next?: string | null
  round: number
  progress?: ReviewProgress
  /** Where "Keep going" leads (a folder's next round); the daily one by default. */
  moreHref?: string
  /** What "All done!" says when there was nothing to review. */
  emptyNote?: string
}) {
  // Keep the cards we started with, even if the page data refreshes mid-round. ("Fix" changes one in place.)
  const [items, setItems] = useState(initial)
  const [place] = useState(() => places.get(initial))
  const [index, setIndex] = useState(place?.index ?? 0)
  const [shown, setShown] = useState(false)
  const [forgot, setForgot] = useState(place?.forgot ?? 0)
  const [took, setTook] = useState(place?.took ?? 0)
  const [fixing, setFixing] = useState(false)
  // The last answer, so Undo can take it back. Its save may still be on its way.
  const last = useRef<{ index: number; rating: 1 | 2 | 3; saved: Promise<Awaited<ReturnType<typeof answerCardAction>> | null> } | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const [undoing, setUndoing] = useState(false)
  const started = useRef(0)
  const cardStart = useRef(0)
  // The page a card came from leads back to this same review.
  const query = useSearchParams().toString()
  const here = `/review${query && `?${query}`}`
  const total = items.length
  const card = items[index]
  const done = index >= total

  useEffect(() => {
    places.set(initial, { index, forgot, took })
  }, [initial, index, forgot, took])

  // A screen reader hears the answer (or the next question), and the keyboard goes on from there.
  const words = useRef<HTMLElement>(null)
  const shownAt = useRef(0)
  const first = useRef(true)
  useEffect(() => {
    if (shown) shownAt.current = Date.now()
    if (!first.current) words.current?.focus({ preventScroll: true })
    first.current = false
  }, [shown, index])

  // Left before the last answer was saved: Home counts again once it is.
  const router = useRouter()
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  useEffect(
    () => () => {
      void saving.current.then(() => {
        if (!document.querySelector(".page-writer, [data-focus]")) router.refresh()
      })
    },
    [router],
  )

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
      if ((e.key === " " || e.key === "Enter") && isScreenKey(e)) {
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
    saving.current = saved
    setCanUndo(true)
  }

  /** Back to the last card, answer showing, with its old schedule. Only the last answer, once. */
  async function undo() {
    const l = last.current
    if (!l || undoing) return
    // Off the Undo button, so Enter rates the card again.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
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
        {!total && !emptyNote && !next ? (
          <WithInfo about="reviews" info="New cards come back the day after you make them.">
            <p className="text-muted-foreground">Nothing to review today.</p>
          </WithInfo>
        ) : (
          <p className="text-muted-foreground">
            {total
              ? `${total} ${total === 1 ? "card" : "cards"} in ${took} min.${forgot ? ` ${forgot === 1 ? "The one you forgot comes" : "The ones you forgot come"} back tomorrow.` : ""}`
              : (emptyNote ?? `Next review: ${next}.`)}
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
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 pt-6 sm:pt-10">
            {/* Opens the page the card came from. Every answer so far is saved. */}
            <Link href={`/p/${card.pageId}?from=${encodeURIComponent(here)}`} className="-my-3 justify-self-start truncate py-3 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {card.pageTitle}
            </Link>
            {!fixing && (
              <PageTitle ref={shown ? undefined : (words as React.Ref<HTMLHeadingElement>)} tabIndex={-1} className="break-words whitespace-pre-wrap outline-none">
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
              <div className="enter-up grid grid-cols-[minmax(0,1fr)] gap-4 border-t pt-7">
                <p ref={words as React.Ref<HTMLParagraphElement>} tabIndex={-1} className="text-lg leading-relaxed break-words whitespace-pre-wrap outline-none"><MathText>{card.back}</MathText></p>
                <QuietButton onClick={() => setFixing(true)}>
                  Fix this card
                </QuietButton>
              </div>
            )
          )}
        </Stage>
        {/* Fixing the card: only its own Save and Cancel. */}
        {!fixing && (
          <Dock
            onClickCapture={(e) => {
              // The second tap of a double tap on "Show answer" isn't an answer. (Keys have no taps: detail is 0.)
              if (shown && e.detail > 0 && Date.now() - shownAt.current < 350) e.stopPropagation()
            }}
          >
            {shown ? (
              <RatingButtons labels={LABELS} suggested={3} onRate={rate} />
            ) : (
              <PenButton main wide="phone" onClick={() => setShown(true)}>
                Show answer
              </PenButton>
            )}
          </Dock>
        )}
      </div>
    </ReviewScreen>
  )
}
