"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, Ellipsis, ExternalLink, Pencil, Square, Volume2, X } from "lucide-react"
import { toast } from "sonner"
import { archiveNotesAction, unarchiveNotesAction } from "@/actions/library"
import { Markdown, speakable } from "@/components/markdown"
import { archiveWithUndo } from "@/components/note/archive"
import { WithInfo } from "@/components/info"
import { Chevron, FocusScreen, GroupLabel, IconButton, PageTitle, QuietButton, Row, Rows, SectionHeading } from "@/components/kit"
import { PenBox } from "@/components/scribbles"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { colour, SOFT } from "@/lib/code-colour"
import { useSpeech } from "@/lib/speech"
import type { Recall } from "@/db/schema"
import type { FullNote, Note } from "@/server/notes"
import { AnimateStep } from "./animate-step"

type PartKey = "say" | "understand" | "code"

const PART_LABEL: Record<PartKey, string> = { say: "Out loud", understand: "Understand", code: "Code" }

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
      <FocusScreen
        header={
          <div className="flex min-w-0 items-center gap-1">
            <IconButton label="Back" edge="start" onClick={back}>
              <ChevronLeft className="size-6" />
            </IconButton>
            <p className="truncate text-muted-foreground">{note.title}</p>
          </div>
        }
      >
        <div key={part} className="enter grid min-w-0 grid-cols-[minmax(0,1fr)] gap-10">
          <div className="flex items-center gap-1">
            <PageTitle>{PART_LABEL[part]}</PageTitle>
            {part === "say" && <Listen text={note.sayIt} />}
          </div>
          {part === "say" && <SayIt note={note} linkMap={linkMap} />}
          {part === "understand" && (
            <>
              <Understand note={note} linkMap={linkMap} problems={full.problems} />
              {note.animate.length > 0 && (
                <div className="grid min-w-0 gap-4">
                  <SectionHeading>Diagram</SectionHeading>
                  <AnimateStep frames={note.animate} />
                </div>
              )}
            </>
          )}
          {part === "code" && <CodeSteps note={note} />}
        </div>
      </FocusScreen>
    )
  }

  const topicHref = `/s/${full.section.id}#t-${full.topic.id}`
  return (
    <FocusScreen
      className="gap-12"
      header={
        <>
          <IconButton label="Close" edge="start" href={topicHref}>
            <X />
          </IconButton>
          <NoteMore note={note} />
        </>
      }
    >
      <div className="grid min-w-0 gap-5">
        <PageTitle>{note.title}</PageTitle>
        {note.archivedAt && (
          <WithInfo about="archived notes" info="It stays out of your lists and reviews. To bring it back, tap ⋯." className="-mt-3">
            <p className="text-sm text-muted-foreground">Archived</p>
          </WithInfo>
        )}
        <Lines text={gistOf(note)} />
        {ways && <Ways recall={ways} />}
        {!gistOf(note) && !ways && <Empty noteId={note.id} what="No main idea yet." />}
      </div>

      {!sayInMore && note.sayIt.trim() && <SayIt note={note} linkMap={linkMap} label />}

      {rows.length > 0 &&
        (moreOpen ? (
          <Rows className="enter -mt-4">
            {rows.map((key) => (
              <Row key={key} label={PART_LABEL[key]} onClick={() => open(key)}>
                <Chevron />
              </Row>
            ))}
          </Rows>
        ) : (
          <QuietButton onClick={() => setMoreOpen(true)} className="-mt-4">
            More
          </QuietButton>
        ))}
    </FocusScreen>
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

/** ⋯ : Edit, Practice (Solve for a problem), Archive (Bring back while archived). */
function NoteMore({ note }: { note: Note }) {
  const router = useRouter()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label="Options" edge="end">
          <Ellipsis />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/n/${note.id}/edit`}>Edit</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/practice?notes=${note.id}`}>{note.kind === "problem" ? "Solve" : "Practice"}</Link>
        </DropdownMenuItem>
        {note.archivedAt ? (
          <DropdownMenuItem
            onSelect={async () => {
              if (!(await unarchiveNotesAction([note.id], true).then(() => true, () => false))) return void toast("That didn't work. Check your connection.")
              router.refresh()
              toast("Brought back. Its reviews start fresh, from tomorrow.")
            }}
          >
            Bring back
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => archiveWithUndo(() => archiveNotesAction([note.id]), router, "this note")}>Archive</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Empty({ noteId, what }: { noteId: string; what: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
      <p>{what}</p>
      <QuietButton strong href={`/n/${noteId}/edit`} className="text-foreground">
        <Pencil className="size-4" /> Add it
      </QuietButton>
    </div>
  )
}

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
        <div className="mb-1 flex items-center justify-between gap-3">
          <SectionHeading>The problem</SectionHeading>
          {note.link && (
            <QuietButton href={note.link} external className="mr-0 shrink-0">
              Open original <ExternalLink className="size-4" />
            </QuietButton>
          )}
        </div>
        {task && (
          <Markdown linkMap={linkMap} className="max-w-[65ch]">
            {task}
          </Markdown>
        )}
        {limits.map((l, i) => (
          <p key={i} className="mt-2 max-w-[65ch] text-muted-foreground">
            <Markdown inline>{l}</Markdown>
          </p>
        ))}
      </div>
      {examples.length > 0 && (
        <div className="min-w-0">
          <SectionHeading className="mb-3">Examples</SectionHeading>
          {/* Pen-drawn box, one row per example. */}
          <div className="relative max-w-[65ch] px-5 py-2 sm:px-6">
            <PenBox />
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
        <p className="max-w-[65ch] type-reading">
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
          <SectionHeading className="mb-3">When to use it</SectionHeading>
          {note.signals.length === 1 ? (
            <p className="max-w-[65ch] type-reading">
              <Markdown inline>{note.signals[0]}</Markdown>
            </p>
          ) : (
            <ul className="grid max-w-[65ch] gap-2">
              {note.signals.map((s, i) => (
                <li key={i} className="flex gap-3 type-reading">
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
          {note.kind === "problem" && note.statement.trim() && <SectionHeading className="mb-3">The idea</SectionHeading>}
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
          <SectionHeading className="mb-3">Problems that use this pattern</SectionHeading>
          <ul className="divide-y">
            {problems.map((p) => (
              <li key={p.id}>
                <Link href={`/n/${p.id}`} className="flex items-center gap-3 min-h-14 py-2">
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
          <GroupLabel>{step.label}</GroupLabel>
          <pre style={SOFT} className="code-block overflow-x-auto font-mono text-sm leading-[2.4]">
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
    <IconButton label={speaking ? "Stop" : "Listen"} onClick={() => (speaking ? stop() : speak(speakable(text)))} className="-my-3">
      {speaking ? <Square className="size-4" /> : <Volume2 className="size-[18px]" />}
    </IconButton>
  )
}

/** The interview answer. With label: a small "Out loud" and the speaker above it (the front of a note). */
function SayIt({ note, linkMap, label = false }: { note: Note; linkMap: Record<string, string>; label?: boolean }) {
  return (
    <div className="grid min-w-0 gap-3">
      {label && (
        <div className="flex items-center gap-1">
          <GroupLabel>Out loud</GroupLabel>
          <Listen text={note.sayIt} />
        </div>
      )}
      <Markdown linkMap={linkMap} className="note-calm max-w-[65ch] [&_strong]:text-foreground">
        {/* Each [pause] starts a new line, so every step of the answer sits on its own line. */}
        {note.sayIt.replace(/\s*\[pause\]\s*/gi, "\n\n")}
      </Markdown>
    </div>
  )
}
