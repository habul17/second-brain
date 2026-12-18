"use client"

import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import { ChevronLeft, ChevronRight, Ellipsis, ExternalLink, Pencil, Square, Volume2, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { archiveNotesAction, unarchiveNotesAction } from "@/actions/library"
import { Markdown, speakable } from "@/components/markdown"
import { archiveWithUndo } from "@/components/note/archive"
import { Outline } from "@/components/scribbles"
import { colour, SOFT } from "@/lib/code-colour"
import { useSpeech } from "@/lib/speech"
import type { Recall } from "@/db/schema"
import type { FullNote, Note } from "@/server/notes"
import { AnimateStep } from "./animate-step"

type PartKey = "say" | "understand" | "code"

const PART_LABEL: Record<PartKey, string> = { say: "Out loud", understand: "Understand", code: "Code" }

const iconButton = "grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground"

/**
 * Reading a note: one short screen. The title, the main idea (a problem: its two ways), what you'd say in an interview,
 * and a quiet "More". More shows up to 3 rows; each opens on its own screen (?part=…), so the phone's back gesture
 * returns here. Focus mode (data-focus): the top bar and tabs hide.
 */
export function NoteView({ full }: { full: FullNote }) {
  const { note, linkMap } = full
  const params = useSearchParams()
  const [moreOpen, setMoreOpen] = useState(false)
  // True once a row was opened from here, so ‹ can step back in history instead of adding to it.
  const pushed = useRef(false)
  const ways = note.kind === "problem" && note.recall ? note.recall : null
  // The answer sits under More for a problem (5 lines), and for an old long answer; a short one is on the front.
  const sayInMore = note.kind === "problem" || words(note.sayIt) > 60
  const rows = partsOf(note, sayInMore)
  const raw = params.get("part")
  const part = rows.includes(raw as PartKey) ? (raw as PartKey) : null

  function open(key: PartKey) {
    pushed.current = true
    window.history.pushState(null, "", `?part=${key}`)
    window.scrollTo({ top: 0 })
  }
  function back() {
    if (pushed.current) window.history.back()
    else window.history.replaceState(null, "", window.location.pathname)
    window.scrollTo({ top: 0 })
  }

  if (part) {
    return (
      <div data-focus className="mx-auto flex min-h-svh w-full max-w-[660px] flex-col px-6 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <header className="flex h-12 items-center gap-1">
          <button type="button" aria-label="Back" onClick={back} className={cn(iconButton, "-ml-2.5")}>
            <ChevronLeft className="size-6" />
          </button>
          <p className="truncate text-muted-foreground">{note.title}</p>
        </header>
        <motion.main
          key={part}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-10 pt-8"
        >
          <div className="flex items-center gap-1">
            <h1 className="text-[28px] leading-tight font-medium tracking-tight">{PART_LABEL[part]}</h1>
            {part === "say" && <Listen text={note.sayIt} />}
          </div>
          {part === "say" && <SayIt note={note} linkMap={linkMap} />}
          {part === "understand" && (
            <>
              <Understand note={note} linkMap={linkMap} problems={full.problems} />
              {note.animate.length > 0 && (
                <div className="grid min-w-0 gap-4">
                  <h2 className={H2}>Diagram</h2>
                  <AnimateStep frames={note.animate} />
                </div>
              )}
            </>
          )}
          {part === "code" && <CodeSteps note={note} />}
        </motion.main>
      </div>
    )
  }

  const topicHref = `/s/${full.section.id}#t-${full.topic.id}`
  return (
    <div data-focus className="mx-auto flex min-h-svh w-full max-w-[660px] flex-col px-6 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <header className="flex h-12 items-center justify-between">
        <Link href={topicHref} aria-label="Close" className={cn(iconButton, "-ml-2.5")}>
          <X className="size-5" />
        </Link>
        <NoteMore note={note} />
      </header>

      <main className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-12 pt-10">
        <div className="grid min-w-0 gap-5">
          <h1 className="text-[28px] leading-tight font-medium tracking-tight text-balance">{note.title}</h1>
          {note.archivedAt && <p className="-mt-3 text-sm text-muted-foreground">Archived · not in reviews.</p>}
          <Lines text={gistOf(note)} />
          {ways && <Ways recall={ways} />}
          {!gistOf(note) && !ways && <Empty noteId={note.id} what="No main idea yet." />}
        </div>

        {!sayInMore && note.sayIt.trim() && <SayIt note={note} linkMap={linkMap} label />}

        {rows.length > 0 &&
          (moreOpen ? (
            <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="-mt-4 divide-y">
              {rows.map((key) => (
                <li key={key}>
                  <button type="button" onClick={() => open(key)} className="flex h-14 w-full items-center justify-between text-left text-lg">
                    {PART_LABEL[key]}
                    <ChevronRight className="size-5 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </motion.ul>
          ) : (
            <button type="button" onClick={() => setMoreOpen(true)} className="-mt-4 flex h-11 w-fit items-center text-muted-foreground transition-colors hover:text-foreground">
              More
            </button>
          ))}
      </main>
    </div>
  )
}

/** The rows under More, at most 3, only the parts the note has. A problem's answer sits here; a concept's is on the front. */
function partsOf(note: Note, sayInMore: boolean): PartKey[] {
  const keys: PartKey[] = []
  if (sayInMore && note.sayIt.trim()) keys.push("say")
  if (note.understand.trim() || note.statement.trim() || note.animate.length || note.signals.length) keys.push("understand")
  if (note.code.length || note.solution.trim()) keys.push("code")
  return keys
}

/** The first sentence of the first plain paragraph (no heading, list, table, code or diagram). */
function firstSentence(markdown: string) {
  const block = markdown
    .trim()
    .split(/\n\s*\n/)
    .find((b) => !/^\s*(#|[-*+] |\d+\. |\||```|>)/.test(b))
  return block?.trim().match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0] ?? block?.trim() ?? ""
}

/** The main idea: the gist, else (a problem) its one-line summary, else the explanation's first sentence. */
const words = (t: string) => t.split(/\s+/).filter(Boolean).length

function gistOf(note: Note) {
  return (
    note.gist.trim() ||
    (note.recall ? firstSentence(note.recall.summary) : "") ||
    (note.kind === "problem" ? firstSentence(note.statement) : "") ||
    firstSentence(note.understand)
  )
}

/** Short lines, each on its own line. One long line is split at its sentences. */
function Lines({ text }: { text: string }) {
  if (!text) return null
  const lines = text.includes("\n") ? text.split("\n") : text.split(/(?<=[.!?])\s+/)
  return (
    <div className="grid gap-2 text-lg leading-relaxed">
      {lines
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l, i) => (
          <p key={i}>
            <Markdown inline>{l}</Markdown>
          </p>
        ))}
    </div>
  )
}

const pretty = (v: string) => v.replace(/\^2/g, "²").replace(/\^3/g, "³")

/** A problem's ways: the pattern, then its time and space in grey underneath. */
function Ways({ recall }: { recall: Recall }) {
  const rows = [...(recall.brute ? [{ label: "Brute", way: recall.brute }] : []), { label: recall.brute ? "Better" : "Way", way: recall.better }]
  return (
    <div className="mt-2 grid gap-5">
      {rows.map(({ label, way }) => (
        <div key={label} className="grid gap-0.5 text-lg leading-relaxed">
          <p>
            <span className="text-muted-foreground">{label}: </span>
            {way.pattern}
          </p>
          <p className="text-base text-muted-foreground">
            {pretty(way.time)} time · {pretty(way.space)} space
          </p>
        </div>
      ))}
    </div>
  )
}

/** ⋯ : Edit, Practice (Solve for a problem), Archive (Bring back while archived). Drawn inline, so it stays dark. */
function NoteMore({ note }: { note: Note }) {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function away(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", away)
    document.addEventListener("keydown", esc)
    return () => {
      document.removeEventListener("pointerdown", away)
      document.removeEventListener("keydown", esc)
    }
  }, [open])

  const item = "flex h-11 w-full items-center rounded-xl px-3.5 text-left hover:bg-accent"
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Options"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="-mr-2.5 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
      >
        <Ellipsis className="size-5" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute top-12 right-0 z-20 grid min-w-44 rounded-2xl bg-secondary p-1.5"
          >
            <li>
              <Link href={`/n/${note.id}/edit`} className={item}>
                Edit
              </Link>
            </li>
            <li>
              <Link href={`/practice?notes=${note.id}`} className={item}>
                {note.kind === "problem" ? "Solve" : "Practice"}
              </Link>
            </li>
            <li>
              {note.archivedAt ? (
                <button
                  type="button"
                  className={item}
                  onClick={async () => {
                    setOpen(false)
                    await unarchiveNotesAction([note.id], true)
                    router.refresh()
                    toast("Brought back. Its reviews start fresh, from tomorrow.")
                  }}
                >
                  Bring back
                </button>
              ) : (
                <button
                  type="button"
                  className={item}
                  onClick={() => {
                    setOpen(false)
                    archiveWithUndo(() => archiveNotesAction([note.id]), router, "this note")
                  }}
                >
                  Archive
                </button>
              )}
            </li>
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

function Empty({ noteId, what }: { noteId: string; what: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
      <p>{what}</p>
      <Link href={`/n/${noteId}/edit`} className="flex h-11 items-center gap-2 text-foreground hover:underline hover:underline-offset-4">
        <Pencil className="size-4" /> Add it
      </Link>
    </div>
  )
}

const H2 = "mb-3 text-lg font-medium"

/** Splits a problem statement into the task, its "**Example:**" lines and its "**Constraints:**" line. */
function splitStatement(text: string) {
  const blocks = text.trim().split(/\n\s*\n/)
  const task: string[] = []
  const examples: string[] = []
  const limits: string[] = []
  for (const block of blocks) {
    const ex = block.match(/^\*\*Example[^*]*\*\*:?\s*([\s\S]*)$/i)
    const lim = block.match(/^\*\*Constraints?:?\*\*:?\s*([\s\S]*)$/i)
    if (ex) examples.push(ex[1].trim())
    else if (lim) limits.push(lim[1].trim())
    else task.push(block)
  }
  return { task: task.join("\n\n"), examples, limits }
}

function Problem({ note, linkMap }: { note: Note; linkMap: Record<string, string> }) {
  const { task, examples, limits } = splitStatement(note.statement)
  return (
    <>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={H2}>The problem</h2>
          {note.link && (
            <a
              href={note.link}
              target="_blank"
              rel="noreferrer noopener"
              className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              Open original <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
        {task && (
          <Markdown linkMap={linkMap} className="max-w-[65ch]">
            {task}
          </Markdown>
        )}
        {limits.map((l, i) => (
          <p key={i} className="mt-2 max-w-[65ch] text-[0.95rem] text-muted-foreground">
            <Markdown inline>{l}</Markdown>
          </p>
        ))}
      </div>
      {examples.length > 0 && (
        <div className="min-w-0">
          <h2 className={H2}>Examples</h2>
          {/* Pen-drawn box, one row per example. */}
          <div className="relative max-w-[65ch] px-5 py-2 sm:px-6">
            <Outline />
            <ul className="relative divide-y">
              {examples.map((e, i) => (
                <li key={i} className="py-3 leading-relaxed">
                  <Markdown inline>{e}</Markdown>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}

/**
 * A pattern note whose explanation opens with a "## " heading shows that first section ("What it is")
 * above the signals, and the rest below them.
 */
function splitFirstSection(markdown: string): [string, string] {
  const text = markdown.trim()
  if (!text.startsWith("## ")) return ["", text]
  const next = text.indexOf("\n## ")
  return next === -1 ? [text, ""] : [text.slice(0, next).trim(), text.slice(next).trim()]
}

/** Splits off a "## Follow-ups" section, so its points can open and close. */
function splitFollowUps(markdown: string): [string, string] {
  const at = markdown.search(/^## Follow-ups\s*$/m)
  if (at === -1) return [markdown, ""]
  const after = markdown.slice(at)
  const end = after.slice(1).search(/^## /m)
  const section = end === -1 ? after : after.slice(0, end + 1)
  return [(markdown.slice(0, at) + (end === -1 ? "" : after.slice(end + 1))).trim(), section.trim()]
}

function Understand({ note, linkMap, problems }: { note: Note; linkMap: Record<string, string>; problems: FullNote["problems"] }) {
  const [first, body] = note.kind === "pattern" ? splitFirstSection(note.understand) : ["", note.understand]
  const [rest, followUps] = splitFollowUps(body)
  return (
    <>
      {note.kind === "problem" && note.statement.trim() && <Problem note={note} linkMap={linkMap} />}

      {note.kind === "problem" && note.recall?.clue.trim() && (
        <p className="max-w-[65ch] text-[1.0625rem] leading-[1.75]">
          <span className="text-muted-foreground">Clue: </span>
          <Markdown inline>{note.recall.clue}</Markdown>
        </p>
      )}

      {first && (
        <div className="min-w-0">
          <Markdown linkMap={linkMap} collapsible="info" className="note-lead note-calm max-w-[65ch]">
            {first}
          </Markdown>
        </div>
      )}

      {note.kind === "pattern" && note.signals.length > 0 && (
        <div className="min-w-0">
          <h2 className={H2}>When to use it</h2>
          {note.signals.length === 1 ? (
            <p className="max-w-[65ch] text-[1.0625rem] leading-[1.75]">
              <Markdown inline>{note.signals[0]}</Markdown>
            </p>
          ) : (
            <ul className="grid max-w-[65ch] gap-2">
              {note.signals.map((s, i) => (
                <li key={i} className="flex gap-3 text-[1.0625rem] leading-[1.75]">
                  <span className="text-muted-foreground">–</span>
                  <span>
                    <Markdown inline>{s}</Markdown>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {rest.trim() ? (
        <div className="min-w-0">
          {note.kind === "problem" && note.statement.trim() && <h2 className={H2}>The idea</h2>}
          <Markdown linkMap={linkMap} collapsible="info" className="note-sections note-calm max-w-[65ch]">
            {rest}
          </Markdown>
        </div>
      ) : first || followUps || (note.kind === "problem" && note.statement.trim()) ? null : (
        <Empty noteId={note.id} what="No explanation yet." />
      )}

      {followUps && (
        <div className="min-w-0">
          <Markdown linkMap={linkMap} collapsible className="note-sections note-calm max-w-[65ch]">
            {followUps}
          </Markdown>
        </div>
      )}

      {problems.length > 0 && (
        <div className="min-w-0">
          <h2 className={H2}>Problems that use this pattern</h2>
          <ul>
            {problems.map((p) => (
              <li key={p.id} className="border-b last:border-b-0">
                <Link href={`/n/${p.id}`} className="flex items-center gap-3 py-2.5 text-[1.0625rem] hover:underline">
                  <span className="min-w-0 flex-1 truncate">{p.title}</span>
                  {p.difficulty && <span className="text-sm text-muted-foreground capitalize">{p.difficulty}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}


/** Code in steps: a short grey label, then the code with room between lines. No line numbers. */
function CodeSteps({ note }: { note: Note }) {
  const steps = [...note.code.map((c) => ({ label: c.file, code: c.code, notes: c.notes ?? [] })), ...(note.kind === "problem" && note.solution.trim() ? [{ label: "Solution", code: note.solution, notes: [] }] : [])]
  return (
    <div className="grid gap-9">
      {steps.map((step, i) => (
        <div key={i} className="grid min-w-0 gap-1.5">
          <p className="text-sm text-muted-foreground">{step.label}</p>
          <pre style={SOFT} className="code-block overflow-x-auto font-mono text-[14px] leading-[2.4]">
            <code dangerouslySetInnerHTML={{ __html: colour(step.code) }} />
          </pre>
          {step.notes.length > 0 && (
            <ul className="mt-1 grid gap-2 text-sm leading-relaxed text-muted-foreground">
              {step.notes.map((n, j) => (
                <li key={j} className="flex gap-3">
                  <span>–</span>
                  <span className="min-w-0">
                    <Markdown inline>{n}</Markdown>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  )
}

/** A small speaker: reads the answer aloud. Hidden where the browser can't speak. */
function Listen({ text }: { text: string }) {
  const { supported, speaking, speak, stop } = useSpeech()
  if (!supported) return null
  return (
    <button type="button" aria-label={speaking ? "Stop" : "Listen"} onClick={() => (speaking ? stop() : speak(speakable(text)))} className={cn(iconButton, "-my-3")}>
      {speaking ? <Square className="size-4" /> : <Volume2 className="size-[18px]" />}
    </button>
  )
}

/** The interview answer. With label: a small "Out loud" and the speaker above it (the front of a note). */
function SayIt({ note, linkMap, label = false }: { note: Note; linkMap: Record<string, string>; label?: boolean }) {
  return (
    <div className="grid min-w-0 gap-3">
      {label && (
        <div className="flex items-center gap-1">
          <p className="text-sm text-muted-foreground">Out loud</p>
          <Listen text={note.sayIt} />
        </div>
      )}
      <Markdown linkMap={linkMap} className="note-calm max-w-[65ch] text-lg leading-[1.8] [&_strong]:text-foreground">
        {/* Each [pause] starts a new line, so every step of the answer sits on its own line. */}
        {note.sayIt.replace(/\s*\[pause\]\s*/gi, "\n\n")}
      </Markdown>
    </div>
  )
}
