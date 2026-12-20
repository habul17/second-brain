"use client"

import { useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { Plus, X } from "lucide-react"
import { toast } from "sonner"
import { addCardAction, deleteCardAction, restoreCardAction, updateCardAction } from "@/actions/cards"
import { Press } from "@/components/press"
import { Outline, PenLine } from "@/components/scribbles"
import type { PageCard } from "@/server/cards"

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
function CardForm({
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

/** A page's cards: tap one to fix it, ✕ to delete it, and add more at the bottom. Focus mode. */
export function CardsView({ page, initial, adding: startAdding }: { page: { id: string; title: string }; initial: PageCard[]; adding: boolean }) {
  const [cards, setCards] = useState(initial)
  const [adding, setAdding] = useState(startAdding || initial.length === 0)
  const [editing, setEditing] = useState<string | null>(null)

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
        <Link href={`/p/${page.id}`} aria-label="Back to the page" className={`${iconButton} -ml-2.5`}>
          <X className="size-5" />
        </Link>
      </header>

      <main className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-8 pt-10">
        <div className="grid gap-2">
          <h1 className="text-[28px] leading-tight font-medium tracking-tight">Cards</h1>
          <p className="truncate text-muted-foreground">{page.title}</p>
        </div>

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
                      <span className="font-medium break-words whitespace-pre-wrap">{card.front}</span>
                      <span className="break-words whitespace-pre-wrap text-muted-foreground">{card.back}</span>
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
          <CardForm submitLabel="Add card" autoFocus onSubmit={add} onCancel={cards.length ? () => setAdding(false) : undefined} />
        ) : (
          <button type="button" onClick={() => setAdding(true)} className={quiet}>
            <Plus className="size-4" /> Add a card
          </button>
        )}
      </main>
    </div>
  )
}
