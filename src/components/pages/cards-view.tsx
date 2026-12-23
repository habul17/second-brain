"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Check, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { addCardAction, deleteCardAction, makeCardsAction, restoreCardAction, unmakeCardsAction, updateCardAction } from "@/actions/cards"
import { WithInfo } from "@/components/info"
import { ErrorText, FocusScreen, IconButton, PageTitle, PenButton, QuietButton } from "@/components/kit"
import { PenLine } from "@/components/scribbles"
import { cn } from "cn"
import type { FoundCard } from "@/lib/card-lines"
import type { PageCard } from "@/server/cards"
import { MathText } from "@/components/formula"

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

/** A card half typed when its screen was closed, by page: its boxes open again with the words in them. */
const halfTyped = new Map<string, { front: string; back: string }>()

/** Question and answer boxes. Used to add a card and to fix one. */
export function CardForm({
  initial,
  keep,
  submitLabel,
  autoFocus,
  onSubmit,
  onCancel,
}: {
  initial?: PageCard
  /** The page this new card is for: its words are kept if the screen closes. */
  keep?: string
  submitLabel: string
  autoFocus?: boolean
  /** Return an error to keep the words; return nothing and the form clears (or closes). */
  onSubmit: (input: { front: string; back: string }) => Promise<string | void>
  onCancel?: () => void
}) {
  const start = initial ?? (keep ? halfTyped.get(keep) : undefined)
  const [front, setFront] = useState(start?.front ?? "")
  const [back, setBack] = useState(start?.back ?? "")
  useEffect(() => {
    if (!keep) return
    if (front.trim() || back.trim()) halfTyped.set(keep, { front, back })
    else halfTyped.delete(keep)
  }, [keep, front, back])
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
      <ErrorText>{error}</ErrorText>
      <div className="mt-3 flex items-center gap-6">
        <PenButton main type="submit" disabled={busy}>
          {submitLabel}
        </PenButton>
        {onCancel && <QuietButton onClick={onCancel}>Cancel</QuietButton>}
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
                <span className={cn("grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1.5 transition-opacity", !on && "opacity-45")}>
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
        <PenButton
          main
          wide
          disabled={busy || picked.size === 0}
          onClick={async () => {
            setBusy(true)
            await onAdd(found.filter((c) => picked.has(c.key)).map((c) => c.key))
            setBusy(false)
          }}
        >
          Add {plural(picked.size)}
        </PenButton>
        {onWrite && (
          <QuietButton onClick={onWrite} className="mx-auto mt-2 flex">
            Add one yourself
          </QuietButton>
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
  const [adding, setAdding] = useState(() => halfTyped.has(page.id) || ((startAdding || initial.length === 0) && startFound.length === 0))
  const [picking, setPicking] = useState(() => !halfTyped.has(page.id) && initial.length === 0 && startFound.length > 0)
  const [editing, setEditing] = useState<string | null>(null)

  async function make(picked: string[]) {
    const res = await makeCardsAction(page.id, { shown: found.map((c) => c.key), picked }).catch(() => null)
    if (!res?.ok) return void toast(res?.error ?? "Couldn't add them. Check your connection.")
    setCards((c) => [...c, ...res.made])
    setFound(res.found)
    setPicking(false)
    if (!res.keys.length) return void toast("The page changed. Try again.")
    if (!res.made.length) return
    const ids = new Set(res.made.map((c) => c.id))
    toast(`${plural(res.made.length)} added`, {
      duration: 10_000,
      action: {
        label: "Undo",
        // The cards go, and their lines can be picked again.
        onClick: async () => {
          const undo = await unmakeCardsAction(page.id, { cardIds: [...ids], keys: res.keys }).catch(() => null)
          if (!undo?.ok) return void toast(undo?.error ?? "Couldn't undo it. Check your connection.")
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
    const back = (again: PageCard) => setCards((c) => (c.some((x) => x.id === again.id) ? c : [...c.slice(0, at), again, ...c.slice(at)]))
    const deleted = await deleteCardAction(card.id).catch(() => undefined)
    // Not deleted: it comes back where it was.
    if (deleted === undefined) {
      back(card)
      return void toast("Couldn't delete it. Check your connection.")
    }
    if (!deleted) return
    toast("Card deleted", {
      duration: 10_000,
      action: {
        label: "Undo",
        // The same card comes back in the same place, with its review dates kept.
        onClick: async () => {
          const res = await restoreCardAction(deleted).catch(() => null)
          if (!res?.ok) return void toast(res?.error ?? "Couldn't bring it back. Check your connection.")
          back(res.card)
        },
      },
    })
  }

  return (
    <FocusScreen
      header={
        picking && cards.length > 0 ? (
          <IconButton label="Back to the cards" edge="start" onClick={() => setPicking(false)}>
            <X />
          </IconButton>
        ) : (
          <IconButton label="Back to the page" edge="start" href={`/p/${page.id}`}>
            <X />
          </IconButton>
        )
      }
    >
      <div className="grid gap-2">
        {picking ? (
          <PageTitle>Pick your cards</PageTitle>
        ) : (
          <WithInfo about="cards" info="Write a line like “Word: meaning” on the page, and it can become a card.">
            <PageTitle>Cards</PageTitle>
          </WithInfo>
        )}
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
                      <button type="button" onClick={() => setEditing(card.id)} aria-label={`Fix this card: ${card.front}`} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1.5 py-1 text-left">
                        <span className="font-medium break-words whitespace-pre-wrap"><MathText>{card.front}</MathText></span>
                        <span className="break-words whitespace-pre-wrap text-muted-foreground"><MathText>{card.back}</MathText></span>
                      </button>
                      <IconButton label={`Delete this card: ${card.front}`} edge="end" onClick={() => remove(card)} className="-mt-1.5">
                        <X className="size-4" />
                      </IconButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {adding ? (
            <div className="grid gap-6">
              <CardForm
                keep={page.id}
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
              <QuietButton onClick={() => setAdding(true)}>
                <Plus className="size-4" /> Add a card
              </QuietButton>
              {found.length > 0 && (
                <QuietButton onClick={() => setPicking(true)}>
                  <Plus className="size-4" /> Make cards from this page
                </QuietButton>
              )}
            </div>
          )}
        </>
      )}
    </FocusScreen>
  )
}
