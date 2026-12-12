"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Eye,
  EyeOff,
  PartyPopper,
  Pencil,
  Square,
  Volume2,
} from "lucide-react"
import { cn } from "cn"
import { Circle, Outline } from "@/components/scribbles"
import { CodeBlock } from "@/components/code-block"
import { AnimateStep } from "./animate-step"
import { Flashcards } from "@/components/flashcards"
import { Markdown, speakable } from "@/components/markdown"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { celebrate } from "@/lib/celebrate"
import { useSpeech } from "@/lib/speech"
import type { FullNote, Note } from "@/server/notes"

type StepKey = "understand" | "animate" | "code" | "say" | "test"

const STEP_LABEL: Record<StepKey, string> = {
  understand: "Understand",
  animate: "Animate",
  code: "Code",
  say: "Say it",
  test: "Test",
}

interface Props {
  full: FullNote
  /** "in 3 days", worked out on the server so it matches on both sides. */
  nextReview: string
  /** The title block, shown above the step in the text column. */
  header: React.ReactNode
  /** Shown under the step in the text column: review date, related notes. */
  children?: React.ReactNode
}

/** Rough minutes a step takes, so the step list can say "about 2 min". */
function minutes(note: Note, key: StepKey) {
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length
  const secs = {
    understand: ((words(note.statement) + words(note.understand)) / 200) * 60,
    animate: note.animate.length * 8,
    code: note.code.reduce((n, c) => n + c.code.split("\n").length, 0) * 4 + note.solution.split("\n").length * 2,
    say: (words(note.sayIt) / 130) * 60 * 2,
    test: (note.questions.length + note.followUps.length) * 30,
  }[key]
  return Math.max(1, Math.round(secs / 60))
}

export function NoteView({ full, nextReview, header, children }: Props) {
  const { note, linkMap } = full
  const hasCode = note.code.length > 0 || note.solution.trim() !== ""
  const steps: StepKey[] = ["understand", ...(note.animate.length ? (["animate"] as const) : []), ...(hasCode ? (["code"] as const) : []), "say", "test"]
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState(1)

  function goTo(i: number) {
    if (i < 0 || i >= steps.length) return
    setDirection(i > step ? 1 : -1)
    setStep(i)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null
      if (el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || el?.isContentEditable) return
      if (document.querySelector("[role=dialog]")) return
      if (e.key === "ArrowRight") goTo(step + 1)
      if (e.key === "ArrowLeft") goTo(step - 1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const key = steps[step]
  const isLast = step === steps.length - 1

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[200px_minmax(0,700px)] lg:gap-x-24">
      {/* Laptop: the 5 steps down the left, level with the title, current one circled. */}
      <nav aria-label="Steps" className="sticky top-24 hidden self-start pl-2 lg:row-span-2 lg:block">
        <ol>
          {steps.map((s, i) => {
            const on = i === step
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={on ? "step" : undefined}
                  className="grid w-full grid-cols-[30px_1fr] items-center gap-x-4 rounded-md py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span className={cn("relative grid h-7 place-items-center font-hand text-xl", on ? "text-foreground" : "text-muted-foreground")}>
                    {i + 1}
                    <Circle className={cn("inset-0 size-full", !on && "text-muted-foreground/40")} />
                  </span>
                  <span className={cn(on ? "font-semibold" : "text-muted-foreground hover:text-foreground")}>{STEP_LABEL[s]}</span>
                  {on && <span className="col-start-2 font-hand text-lg leading-none text-muted-foreground">about {minutes(note, s)} min</span>}
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <div className="grid min-w-0 grid-cols-1 content-start gap-[18px]">
      {header}
      {/* Phone and tablet: the same steps as one row of circled numbers, the current one named under it. */}
      <div className="grid gap-1.5 lg:hidden">
        <ol aria-label="Steps" className="flex items-center gap-3">
          {steps.map((s, i) => {
            const on = i === step
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={on ? "step" : undefined}
                  aria-label={STEP_LABEL[s]}
                  className={cn("relative grid h-8 w-9 place-items-center rounded-md font-hand text-xl focus-visible:outline-2 focus-visible:outline-offset-2", on ? "text-foreground" : "text-muted-foreground")}
                >
                  {i + 1}
                  <Circle className={cn("inset-0 size-full", !on && "text-muted-foreground/40")} />
                </button>
              </li>
            )
          })}
        </ol>
        <p className="flex items-baseline gap-2">
          <span className="font-semibold">{STEP_LABEL[key]}</span>
          <span className="font-hand text-lg leading-none text-muted-foreground">about {minutes(note, key)} min</span>
        </p>
      </div>
      {/* Step body */}
      <div className="min-h-[22rem] pt-4 pb-16 sm:pt-6 lg:pt-10 lg:pb-24">
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.section
            key={key}
            custom={direction}
            initial={{ opacity: 0, x: direction * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -28 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="grid min-w-0 grid-cols-1 gap-11"
          >
            {key === "understand" && <Understand note={note} linkMap={linkMap} problems={full.problems} />}
            {key === "animate" && <AnimateStep frames={note.animate} />}
            {key === "code" && <CodeStep note={note} />}
            {key === "say" && <SayIt note={note} linkMap={linkMap} />}
            {key === "test" && (
              <Flashcards
                cards={[
                  ...note.questions.map((c) => ({ ...c, label: "Question" })),
                  ...note.followUps.map((c) => ({ ...c, label: "Interviewer follow-up" })),
                ]}
                linkMap={linkMap}
                onFinish={() => celebrate()}
                finished={(r) => (
                  <div className="grid justify-items-center gap-6 rounded-3xl border-2 border-foreground bg-card px-7 py-14 text-center">
                    <div className="grid size-14 place-items-center rounded-full bg-foreground text-background">
                      <PartyPopper className="size-7" />
                    </div>
                    <div className="grid gap-1">
                      <div className="text-2xl font-semibold">You went through it all</div>
                      <div className="text-muted-foreground">
                        You knew {r.firstTry} of {r.total} on the first try. Next review: {nextReview}.
                      </div>
                    </div>
                    <Button asChild size="lg" className="h-11 px-5 text-base">
                      <Link href={`/s/${full.section.id}#t-${full.topic.id}`}>
                        Back to {full.topic.name} <ArrowRight />
                      </Link>
                    </Button>
                  </div>
                )}
              />
            )}
          </motion.section>
        </AnimatePresence>
      </div>

      {/* Next bar: sticks to the bottom so Next is always in reach on long notes. */}
      <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 bg-background/90 pt-3 pb-[max(1.125rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        <Button variant="ghost" onClick={() => goTo(step - 1)} disabled={step === 0} className="px-2 text-muted-foreground">
          <ArrowLeft /> Back
        </Button>
        {!isLast && (
          <button
            type="button"
            onClick={() => goTo(step + 1)}
            className="group relative inline-flex h-12 items-center gap-2.5 rounded-lg px-6 font-semibold transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 active:translate-y-px"
          >
            <Outline strong />
            Next: {STEP_LABEL[steps[step + 1]]} <ArrowRight className="size-4" />
          </button>
        )}
      </div>
      {children}
      </div>
    </div>
  )
}

function Empty({ noteId, what }: { noteId: string; what: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
      <p>{what}</p>
      <Button asChild variant="outline" size="sm">
        <Link href={`/n/${noteId}/edit`}>
          <Pencil /> Add it
        </Link>
      </Button>
    </div>
  )
}

function Label({ children, className }: { children: string; className?: string }) {
  return <div className={cn("mb-3 text-xs font-bold tracking-wider text-muted-foreground uppercase", className)}>{children}</div>
}

const H2 = "mb-3 text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground"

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
          <Markdown linkMap={linkMap} className="note-lead max-w-[65ch]">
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
                  <span className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-foreground" />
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
          <Markdown linkMap={linkMap} className="note-sections max-w-[65ch]">
            {rest}
          </Markdown>
        </div>
      ) : first || followUps ? null : (
        <Empty noteId={note.id} what="No explanation yet." />
      )}

      {followUps && (
        <div className="min-w-0">
          <Markdown linkMap={linkMap} collapsible className="note-sections max-w-[65ch]">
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

function CodeStep({ note }: { note: Note }) {
  return (
    <div className="grid gap-8 pt-6">
      {note.code.map((snippet, i) => (
        <CodeBlock key={i} file={snippet.file} code={snippet.code} notes={snippet.notes} />
      ))}
      {note.kind === "problem" && note.solution.trim() && <CodeBlock file="solution.cpp" code={note.solution} />}
      {note.kind === "problem" && note.testCases.length > 0 && (
        <div className="grid gap-3">
          <div className="text-sm font-medium text-muted-foreground">Test cases</div>
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b bg-muted/60">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Input</th>
                  <th className="px-4 py-2.5 font-medium">Expected</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {note.testCases.map((t, i) => (
                  <tr key={i} className="align-top">
                    <td className="px-4 py-2.5 whitespace-pre-wrap">{t.input}</td>
                    <td className="px-4 py-2.5 whitespace-pre-wrap">{t.expected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function SayIt({ note, linkMap }: { note: Note; linkMap: Record<string, string> }) {
  const [practice, setPractice] = useState(false)
  const [round, setRound] = useState(0)
  const { supported, speaking, speak, stop } = useSpeech()

  if (!note.sayIt.trim()) return <Empty noteId={note.id} what="No interview answer yet." />

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {supported ? (
          <Button variant="outline" size="lg" onClick={() => (speaking ? stop() : speak(speakable(note.sayIt)))}>
            {speaking ? <Square /> : <Volume2 />} {speaking ? "Stop" : "Listen"}
          </Button>
        ) : (
          <span />
        )}
        <label htmlFor="hide-keywords" className="flex cursor-pointer items-center gap-2.5 text-sm">
          {practice ? <EyeOff className="size-4 text-muted-foreground" /> : <Eye className="size-4 text-muted-foreground" />}
          Hide key words
          <Switch
            id="hide-keywords"
            checked={practice}
            onCheckedChange={(on) => {
              setPractice(on)
              setRound((r) => r + 1)
            }}
          />
        </label>
      </div>

      <div className="min-w-0">
        <Markdown key={round} linkMap={linkMap} mode="marker" hideKeywords={practice} className="max-w-[65ch] leading-[1.9]">
          {/* Each [pause] starts a new line, so every step of the answer sits on its own line. */}
          {note.sayIt.replace(/\s*\[pause\]\s*/gi, "\n\n")}
        </Markdown>
        {practice && <p className="mt-5 text-sm text-muted-foreground">Say the full answer out loud. Tap a blank only if you get stuck.</p>}
      </div>

      {note.keyPoints.length > 0 && (
        <div className="min-w-0">
          <Label>Key points your answer must hit</Label>
          <ol className="grid max-w-[65ch]">
            {note.keyPoints.map((k, i) => (
              <li key={i} className="flex items-baseline gap-3 border-b py-2.5 leading-relaxed last:border-b-0">
                <span className="w-4 shrink-0 text-sm text-muted-foreground tabular-nums">{i + 1}</span>
                <span>
                  <Markdown inline>{k}</Markdown>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  )
}
