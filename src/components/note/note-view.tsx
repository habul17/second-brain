"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import { Ellipsis, ExternalLink, Pencil, Square, Volume2, X } from "lucide-react"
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

const quiet = "flex h-11 w-fit items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"

interface Props {
  full: FullNote
}

/**
 * Reading a note: one screen. The title, the main idea (a problem's two ways), what you'd say in an interview,
 * and one closed "More" for everything else. Close with ✕. Focus mode (data-focus): the top bar and tabs hide.
 */
export function NoteView({ full }: Props) {
  const { note, linkMap } = full
  const [more, setMore] = useState(false)
  const topicHref = `/s/${full.section.id}#t-${full.topic.id}`
  // A problem shows its two ways; its longer interview answer then sits under More.
  const waysShown = note.kind === "problem" && !!note.recall
  const extras = moreParts(note, waysShown)

  return (
    <div data-focus className="mx-auto flex min-h-svh w-full max-w-[660px] flex-col px-6 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <header className="flex h-12 items-center justify-between">
        <Link href={topicHref} aria-label="Close" className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground">
          <X className="size-5" />
        </Link>
        <NoteMore note={note} />
      </header>

      <main className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-10 pt-10">
        <div className="grid min-w-0 gap-5">
          <h1 className="text-[28px] leading-tight font-medium tracking-tight text-balance">{note.title}</h1>
          {note.archivedAt && <p className="-mt-3 text-sm text-muted-foreground">Archived · not in reviews.</p>}
          <Gist note={note} linkMap={linkMap} />
        </div>

        {waysShown && note.recall && <Ways recall={note.recall} />}

        {note.sayIt.trim() && !waysShown && (
          <Part label="Say it">
            <SayIt note={note} linkMap={linkMap} />
          </Part>
        )}

        {extras.length > 0 &&
          (more ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-14 border-t pt-10">
              {extras.includes("say") && (
                <Part label="Say it">
                  <SayIt note={note} linkMap={linkMap} />
                </Part>
              )}
              {extras.includes("understand") && (
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-10">
                  <Understand note={note} linkMap={linkMap} problems={full.problems} />
                </div>
              )}
              {extras.includes("animate") && (
                <Part label="Diagram">
                  <AnimateStep frames={note.animate} />
                </Part>
              )}
              {extras.includes("code") && (
                <Part label="Code">
                  <CodeSteps note={note} />
                </Part>
              )}
            </motion.div>
          ) : (
            <button type="button" onClick={() => setMore(true)} aria-expanded={false} className={cn(quiet, "-mt-4")}>
              More <span className="text-muted-foreground/70">· {extras.map((k) => MORE_LABEL[k](note)).join(" · ")}</span>
            </button>
          ))}
      </main>
    </div>
  )
}

type MoreKey = "understand" | "animate" | "code" | "say"

const MORE_LABEL: Record<MoreKey, (n: Note) => string> = {
  understand: (n) => (n.kind === "problem" && n.statement.trim() ? "Problem" : "Explanation"),
  animate: () => "Diagram",
  code: () => "Code",
  say: () => "Say it",
}

/** What sits under "More": only the parts the note has. */
function moreParts(note: Note, sayInMore: boolean): MoreKey[] {
  const keys: MoreKey[] = []
  if (sayInMore && note.sayIt.trim()) keys.push("say")
  if (note.understand.trim() || note.statement.trim()) keys.push("understand")
  if (note.animate.length) keys.push("animate")
  if (note.code.length || note.solution.trim()) keys.push("code")
  return keys
}

function Part({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      {children}
    </div>
  )
}

/** The first plain paragraph of some Markdown (no heading, list, table, code or diagram). */
function firstParagraph(markdown: string) {
  const block = markdown
    .trim()
    .split(/\n\s*\n/)
    .find((b) => !/^\s*(#|[-*+] |\d+\. |\||```|>)/.test(b))
  return block?.trim() ?? ""
}

/** The main idea: the gist, else a problem's one-line summary, else the first paragraph of the explanation. */
function Gist({ note, linkMap }: { note: Note; linkMap: Record<string, string> }) {
  const text = note.gist.trim() || note.recall?.summary.trim() || firstParagraph(note.understand) || firstParagraph(note.statement)
  if (!text) return <Empty noteId={note.id} what="No main idea yet." />
  return (
    <Markdown linkMap={linkMap} className="note-calm max-w-[65ch] text-lg leading-[1.8]">
      {text}
    </Markdown>
  )
}

const pretty = (v: string) => v.replace(/\^2/g, "²").replace(/\^3/g, "³")

/** A problem's two ways, as on its review card: pattern, time and space for each, then the clue. */
function Ways({ recall }: { recall: Recall }) {
  const rows = [...(recall.brute ? [{ label: "Brute force", way: recall.brute }] : []), { label: recall.brute ? "Better" : "Way", way: recall.better }]
  const cols = "grid grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,1fr)]"
  return (
    <div className="grid min-w-0 gap-3">
      {/* Column names once, above both rows. */}
      <div className={cn(cols, "px-1 text-sm text-muted-foreground")}>
        <span className="px-3" />
        <span className="px-3">Time</span>
        <span className="px-3">Space</span>
      </div>
      {rows.map(({ label, way }) => (
        <div key={label} className="grid min-w-0 gap-1.5">
          <p className="text-sm text-muted-foreground">{label}</p>
          <div className={cn(cols, "relative divide-x px-1 py-1")}>
            <Outline />
            {[way.pattern, pretty(way.time), pretty(way.space)].map((v, i) => (
              <span key={i} className="truncate px-3 py-2.5 text-[0.95rem]">
                {v}
              </span>
            ))}
          </div>
        </div>
      ))}
      {recall.clue.trim() && (
        <p className="mt-3 max-w-[65ch] leading-relaxed">
          <span className="text-muted-foreground">Clue: </span>
          <Markdown inline>{recall.clue}</Markdown>
        </p>
      )}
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
