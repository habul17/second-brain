"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import { ChevronLeft, Ellipsis, ExternalLink, Pencil, Square, Volume2, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { archiveNotesAction, unarchiveNotesAction } from "@/actions/library"
import { Markdown, speakable } from "@/components/markdown"
import { archiveWithUndo } from "@/components/note/archive"
import { Rays } from "@/components/rays"
import { Outline } from "@/components/scribbles"
import { colour, SOFT } from "@/lib/code-colour"
import { minutesLeft, PART_LABEL, partsOf } from "@/lib/note-parts"
import { readingSpot } from "@/lib/reading-spot"
import { useSpeech } from "@/lib/speech"
import type { FullNote, Note } from "@/server/notes"
import { AnimateStep } from "./animate-step"

const press = { whileTap: { scale: 0.98 }, transition: { type: "spring", stiffness: 500, damping: 30 } } as const
const quiet = "flex h-12 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
const main = "relative flex h-14 w-full items-center justify-center gap-1.5 text-base font-medium"

interface Props {
  full: FullNote
  /** The part to open at (from Home's "Continue reading"). */
  startPart?: number
  /** The next note in this topic, for the end screen. */
  next: { id: string; title: string; minutes: number } | null
}

/**
 * Reading a note, one part at a time: ✕, a pen line that inks in, ⋯; the part; a big Next and a small ‹.
 * Focus mode (data-focus): the top bar and tabs hide.
 */
export function NoteView({ full, startPart = 0, next }: Props) {
  const { note, linkMap } = full
  const parts = partsOf(note)
  const [part, setPart] = useState(Math.min(Math.max(startPart, 0), parts.length - 1))
  const [done, setDone] = useState(false)
  const [direction, setDirection] = useState(1)
  const topicHref = `/s/${full.section.id}#t-${full.topic.id}`

  function goTo(i: number) {
    if (i < 0) return
    if (i >= parts.length) {
      setDone(true)
      window.scrollTo({ top: 0 })
      return
    }
    setDirection(i > part ? 1 : -1)
    setPart(i)
    window.scrollTo({ top: 0 })
  }

  // Remember where you stopped, so Home can offer "Continue reading". Reaching the last part counts as finished.
  useEffect(() => {
    if (part >= parts.length - 1) readingSpot.clear(note.id)
    else if (part > 0) readingSpot.save({ userId: note.userId, noteId: note.id, title: note.title, part, minutesLeft: minutesLeft(note, part) })
  }, [part, parts.length, note])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null
      if (el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || el?.isContentEditable || done) return
      if (e.key === "ArrowRight") goTo(part + 1)
      if (e.key === "ArrowLeft") goTo(part - 1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  if (done) {
    return (
      <motion.div data-focus initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto flex min-h-svh w-full max-w-[660px] flex-col px-6">
        <div className="flex flex-1 flex-col justify-center gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-[28px] leading-tight font-medium tracking-tight">Done!</h1>
            <Rays className="mb-7 h-6 w-12" />
          </div>
          {note.archivedAt && <p className="text-muted-foreground">Archived · not in reviews.</p>}
        </div>
        <div className="mb-[max(1.5rem,env(safe-area-inset-bottom))] grid gap-2">
          {next ? (
            <>
              <motion.div {...press}>
                <Link href={`/n/${next.id}`} className={main}>
                  <Outline strong />
                  Next note <span className="text-muted-foreground">· {next.minutes} min</span>
                </Link>
              </motion.div>
              <Link href={topicHref} className={quiet}>
                Back to topic
              </Link>
            </>
          ) : (
            <motion.div {...press}>
              <Link href={topicHref} className={main}>
                <Outline strong />
                Back to topic
              </Link>
            </motion.div>
          )}
        </div>
      </motion.div>
    )
  }

  const key = parts[part]
  const last = part === parts.length - 1
  return (
    <div data-focus className="mx-auto flex min-h-svh w-full max-w-[660px] flex-col px-6 pt-4">
      <header className="relative flex h-12 items-center gap-3">
        <Link href={topicHref} aria-label="Close" className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground">
          <X className="size-5" />
        </Link>
        <PenLine part={part} parts={parts.length} label={PART_LABEL[key]} onJump={goTo} />
        <NoteMore note={note} />
      </header>

      <AnimatePresence mode="wait" custom={direction} initial={false}>
        <motion.main
          key={key}
          custom={direction}
          initial={{ opacity: 0, x: direction * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direction * -24 }}
          transition={{ duration: 0.2 }}
          className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-3 pt-12 pb-10"
        >
          <p className="text-sm text-muted-foreground">{PART_LABEL[key]}</p>
          {part === 0 && <h1 className="-mt-1 mb-5 text-[28px] leading-tight font-medium tracking-tight text-balance">{note.title}</h1>}
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-10">
            {key === "understand" && <Understand note={note} linkMap={linkMap} problems={full.problems} />}
            {key === "animate" && <AnimateStep frames={note.animate} />}
            {key === "code" && <CodeSteps note={note} />}
            {key === "say" && <SayIt note={note} linkMap={linkMap} />}
          </div>
        </motion.main>
      </AnimatePresence>

      <div className="sticky bottom-0 -mx-6 flex items-center gap-2 bg-background px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {part > 0 && (
          <button type="button" aria-label="Back" onClick={() => goTo(part - 1)} className="-ml-2.5 grid size-14 shrink-0 place-items-center text-muted-foreground transition-colors hover:text-foreground">
            <ChevronLeft className="size-6" />
          </button>
        )}
        <motion.div {...press} className="flex-1">
          <button type="button" onClick={() => goTo(part + 1)} className={main}>
            <Outline strong />
            {last ? "Finish" : "Next"}
          </button>
        </motion.div>
      </div>
    </div>
  )
}

/** The thin pen line: inks in as you go. Tap anywhere on it to jump to that part (the tap area is 44px tall). */
function PenLine({ part, parts, label, onJump }: { part: number; parts: number; label: string; onJump: (i: number) => void }) {
  return (
    <button
      type="button"
      aria-label={`Part ${part + 1} of ${parts}: ${label}`}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        onJump(Math.min(parts - 1, Math.floor(((e.clientX - box.left) / box.width) * parts)))
      }}
      className="relative h-11 flex-1"
    >
      {[false, true].map((ink) => (
        <svg
          key={String(ink)}
          viewBox="0 0 400 12"
          preserveAspectRatio="none"
          fill="none"
          aria-hidden="true"
          className={cn("absolute inset-x-0 top-1/2 h-3 w-full -translate-y-1/2 transition-[clip-path] duration-500", ink ? "text-mark" : "text-border")}
          style={ink ? { clipPath: `inset(0 ${100 - ((part + 1) / parts) * 100}% 0 0)` } : undefined}
        >
          <path d="M2 7 C 90 3, 200 9, 300 5 S 380 7, 398 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      ))}
    </button>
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
        aria-label="More"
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
      ) : first || followUps ? null : (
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

/** The interview answer, key words in medium weight, and a small Listen. */
function SayIt({ note, linkMap }: { note: Note; linkMap: Record<string, string> }) {
  const { supported, speaking, speak, stop } = useSpeech()
  return (
    <div className="grid gap-6">
      <Markdown linkMap={linkMap} className="note-calm max-w-[65ch] text-lg leading-[1.9] [&_strong]:text-foreground">
        {/* Each [pause] starts a new line, so every step of the answer sits on its own line. */}
        {note.sayIt.replace(/\s*\[pause\]\s*/gi, "\n\n")}
      </Markdown>
      {supported && (
        <button
          type="button"
          onClick={() => (speaking ? stop() : speak(speakable(note.sayIt)))}
          className="-ml-1 flex h-11 w-fit items-center gap-2 px-1 text-muted-foreground transition-colors hover:text-foreground"
        >
          {speaking ? <Square className="size-5" /> : <Volume2 className="size-5" />} {speaking ? "Stop" : "Listen"}
        </button>
      )}
    </div>
  )
}
