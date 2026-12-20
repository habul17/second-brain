"use client"

import { useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { Check, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { addCardAction, deleteCardAction, makeCardsAction, restoreCardAction, unmakeCardsAction, updateCardAction } from "@/actions/cards"
import { Press } from "@/components/press"
import { Outline, PenLine } from "@/components/scribbles"
import { cn } from "cn"
import type { FoundCard } from "@/lib/card-lines"
import type { PageCard } from "@/server/cards"
import { MathText } from "@/components/formula"

const iconButton = "grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
const quiet = "inline-flex h-11 w-fit items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
const saveButton = "relative inline-flex h-12 items-center rounded-lg px-6 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"

/** A text box that grows with its words, with a pen line under it. */
function Box({ value, onChange, onEnter, label, autoFocus, hint }: { value: string; onChange: (v: string) => void; onEnter: () => void; label: string; autoFocus?: boolean; hint: "next" | "done" }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <span className="relative block">
      <textarea
        ref={ref}
        rows={1}
        value={value}
        autoFocus={autoFocus}
        aria-label={label}
        placeholder={label}
        enterKeyHint={hint}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Enter moves on; Shift+Enter makes a new line.
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return
          e.preventDefault()
          onEnter()
        }}
        className="peer block w-full resize-none overflow-hidden bg-transparent px-0.5 py-3 text-base leading-snug outline-none placeholder:text-muted-foreground/60"
      />
      <PenLine />
    </span>
  )
}

/** Question and answer boxes. Used to add a card and to fix one. */
export function CardForm({
  initial,
  submitLabel,
  autoFocus,
  onSubmit,
  onCancel,
}: {
  initial?: PageCard
  submitLabel: string
  autoFocus?: boolean
  /** Return an error to keep the words; return nothing and the form clears (or closes). */
  onSubmit: (input: { front: string; back: string }) => Promise<string | void>
  onCancel?: () => void
}) {
  const [front, setFront] = useState(initial?.front ?? "")
  const [back, setBack] = useState(initial?.back ?? "")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  async function submit() {
    if (busy) return
    setBusy(true)
    const err = await onSubmit({ front, back }).catch(() => "Couldn't save. Check your connection.")
    setBusy(false)
    if (err) return setError(err)
    setError(null)
    setFront("")
    setBack("")
    // Ready for the next card.
    form.current?.querySelector("textarea")?.focus()
  }

  return (
    <form
      ref={form}
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <Box label="Question" value={front} onChange={setFront} autoFocus={autoFocus} hint="next" onEnter={() => form.current?.querySelectorAll("textarea")[1]?.focus()} />
      <Box label="Answer" value={back} onChange={setBack} hint="done" onEnter={() => void submit()} />
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <div className="mt-3 flex items-center gap-6">
        <Press>
          <button type="submit" disabled={busy} className={saveButton}>
            <Outline strong />
            {submitLabel}
          </button>
        </Press>
        {onCancel && (
          <button type="button" onClick={onCancel} className={quiet}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

const plural = (n: number) => `${n} ${n === 1 ? "card" : "cards"}`

/**
 * The cards the page's lines could make, all ticked: untick any, then add the rest.
 * Every card shown here is remembered, so the unticked ones aren't offered again.
 */
/** `onWrite`: a quiet "Add one yourself" under the button, for a page with no cards yet. */
function PickCards({ found, onAdd, onWrite }: { found: FoundCard[]; onAdd: (picked: string[]) => Promise<void>; onWrite?: () => void }) {
  const [picked, setPicked] = useState(() => new Set(found.map((c) => c.key)))
  const [busy, setBusy] = useState(false)
  const toggle = (key: string) =>
    setPicked((p) => {
      const next = new Set(p)
      if (!next.delete(key)) next.add(key)
      return next
    })
  return (
    <>
      <ul className="grid divide-y">
        {found.map((c) => {
          const on = picked.has(c.key)
          return (
            <li key={c.key} className="py-1 first:pt-0">
              <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c.key)} className="flex w-full items-start gap-4 py-3 text-left">
                <span className={cn("grid min-w-0 flex-1 gap-1.5 transition-opacity", !on && "opacity-45")}>
                  <span className="font-medium break-words whitespace-pre-wrap"><MathText>{c.front}</MathText></span>
                  <span className="break-words whitespace-pre-wrap text-muted-foreground"><MathText>{c.back}</MathText></span>
                </span>
                <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border transition-colors", on ? "border-foreground" : "border-muted-foreground/50")}>
                  {on && <Check className="size-3.5" strokeWidth={3} />}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {/* Always in view at the bottom, however long the list. */}
      <div className="sticky bottom-0 -mx-6 bg-background px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Press>
          <button
            type="button"
            disabled={busy || picked.size === 0}
            onClick={async () => {
              setBusy(true)
              await onAdd(found.filter((c) => picked.has(c.key)).map((c) => c.key))
              setBusy(false)
            }}
            className={cn(saveButton, "w-full justify-center")}
          >
            <Outline strong />
            Add {plural(picked.size)}
          </button>
        </Press>
        {onWrite && (
          <button type="button" onClick={onWrite} className={cn(quiet, "mx-auto mt-2 flex")}>
            Add one yourself
          </button>
        )}
      </div>
    </>
  )
}

/** A page's cards: tap one to fix it, ✕ to delete it, and add more at the bottom. Focus mode. */
export function CardsView({
  page,
  initial,
  found: startFound,
  adding: startAdding,
}: {
  page: { id: string; title: string }
  initial: PageCard[]
  /** Cards the page's own lines could make. Never added unless picked. */
  found: FoundCard[]
  adding: boolean
}) {
  const [cards, setCards] = useState(initial)
  const [found, setFound] = useState(startFound)
  // No cards yet: lines to make cards from open straight on the pick list; with none, on the boxes.
  const [adding, setAdding] = useState((startAdding || initial.length === 0) && startFound.length === 0)
  const [picking, setPicking] = useState(initial.length === 0 && startFound.length > 0)
  const [editing, setEditing] = useState<string | null>(null)

  async function make(picked: string[]) {
    const res = await makeCardsAction(page.id, { shown: found.map((c) => c.key), picked })
    if (!res.ok) return void toast(res.error)
    setCards((c) => [...c, ...res.made])
    setFound(res.found)
    setPicking(false)
    if (!res.keys.length) return void toast("The page changed. Try again.")
    if (!res.made.length) return
    const ids = new Set(res.made.map((c) => c.id))
    toast(`${plural(res.made.length)} added`, {
      action: {
        label: "Undo",
        // The cards go, and their lines can be picked again.
        onClick: async () => {
          const undo = await unmakeCardsAction(page.id, { cardIds: [...ids], keys: res.keys })
          if (!undo.ok) return void toast(undo.error)
          setCards((c) => c.filter((x) => !ids.has(x.id)))
          setFound(undo.found)
        },
      },
    })
  }

  async function add(input: { front: string; back: string }) {
    const res = await addCardAction(page.id, input)
    if (!res.ok) return res.error
    setCards((c) => [...c, res.card])
  }

  async function remove(card: PageCard) {
    const at = cards.findIndex((x) => x.id === card.id)
    setCards((c) => c.filter((x) => x.id !== card.id))
    const deleted = await deleteCardAction(card.id)
    if (!deleted) return
    toast("Card deleted", {
      action: {
        label: "Undo",
        // The same card comes back in the same place, with its review dates kept.
        onClick: async () => {
          const res = await restoreCardAction(deleted)
          if (!res.ok) return void toast(res.error)
          setCards((c) => (c.some((x) => x.id === res.card.id) ? c : [...c.slice(0, at), res.card, ...c.slice(at)]))
        },
      },
    })
  }

  return (
    <div data-focus className="mx-auto flex min-h-svh w-full max-w-[680px] flex-col px-6 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <header className="flex h-12 items-center">
        {picking && cards.length > 0 ? (
          <button type="button" onClick={() => setPicking(false)} aria-label="Back to the cards" className={`${iconButton} -ml-2.5`}>
            <X className="size-5" />
          </button>
        ) : (
          <Link href={`/p/${page.id}`} aria-label="Back to the page" className={`${iconButton} -ml-2.5`}>
            <X className="size-5" />
          </Link>
        )}
      </header>

      <main className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-8 pt-10">
        <div className="grid gap-2">
          <h1 className="text-[28px] leading-tight font-medium tracking-tight">{picking ? "Pick your cards" : "Cards"}</h1>
          <p className="truncate text-muted-foreground">{page.title}</p>
        </div>

        {picking ? (
          <PickCards
            found={found}
            onAdd={make}
            onWrite={
              cards.length === 0
                ? () => {
                    setPicking(false)
                    setAdding(true)
                  }
                : undefined
            }
          />
        ) : (
          <>
            {cards.length > 0 && (
              <ul className="grid divide-y">
                {cards.map((card) => (
                  <li key={card.id} className="py-3 first:pt-0">
                    {editing === card.id ? (
                      <CardForm
                        initial={card}
                        submitLabel="Save"
                        autoFocus
                        onCancel={() => setEditing(null)}
                        onSubmit={async (input) => {
                          const res = await updateCardAction(card.id, input)
                          if (!res.ok) return res.error
                          setCards((c) => c.map((x) => (x.id === card.id ? res.card : x)))
                          setEditing(null)
                        }}
                      />
                    ) : (
                      <div className="flex items-start gap-2">
                        <button type="button" onClick={() => setEditing(card.id)} aria-label={`Fix this card: ${card.front}`} className="grid min-w-0 flex-1 gap-1.5 py-1 text-left">
                          <span className="font-medium break-words whitespace-pre-wrap"><MathText>{card.front}</MathText></span>
                          <span className="break-words whitespace-pre-wrap text-muted-foreground"><MathText>{card.back}</MathText></span>
                        </button>
                        <button type="button" onClick={() => remove(card)} aria-label={`Delete this card: ${card.front}`} className={`${iconButton} -mr-2.5 -mt-1.5`}>
                          <X className="size-4" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {adding ? (
              <div className="grid gap-6">
                {cards.length === 0 && found.length === 0 && <p className="text-muted-foreground">Tip: lines like &ldquo;Word: meaning&rdquo; on the page can become cards.</p>}
                <CardForm
                  submitLabel="Add card"
                  autoFocus
                  onSubmit={add}
                  onCancel={
                    cards.length || found.length
                      ? () => {
                          setAdding(false)
                          // No cards yet: back to the pick list it came from.
                          if (!cards.length) setPicking(true)
                        }
                      : undefined
                  }
                />
              </div>
            ) : (
              <div className="grid">
                <button type="button" onClick={() => setAdding(true)} className={quiet}>
                  <Plus className="size-4" /> Add a card
                </button>
                {found.length > 0 && (
                  <button type="button" onClick={() => setPicking(true)} className={quiet}>
                    <Plus className="size-4" /> Make cards from this page
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}
