"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import type { Recall, Way } from "@/db/schema"
import { Outline } from "@/components/scribbles"
import { colour, SOFT } from "@/lib/code-colour"
import { suggestRating } from "@/lib/keypoints"
import { bigO, matchRecall, PARTS, type PartKey, type RowKey } from "@/lib/recall-match"
import { useSpeechRecognition } from "@/lib/speech-recognition"
import type { ReviewItem } from "@/server/review"
import { Dock, MicButton, penButton, RatingButtons, Stage } from "./parts"
import type { ReviewOutcome } from "./review-session"

const quiet = "flex h-12 items-center px-2 text-muted-foreground transition-colors hover:text-foreground"

// Shown on the first 3 problem cards only, then you know.
const HINT_KEY = "sb:row-hint"

// Patterns to pick from when Stuck?, besides the user's own pattern notes.
const COMMON = ["Nested loops", "Hashing", "Two Pointers", "Sliding Window", "Binary Search", "Sorting", "Prefix Sum", "Stack"]

/** "O(n^2)" → "O(n²)": how Big-O reads best. */
const pretty = (v: string) => v.replace(/\^2/g, "²").replace(/\^3/g, "³")

/** A small stable number from a string, so the choices don't reshuffle on every render. */
function seed(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0
  return Math.abs(h)
}

/** The right pattern plus 2 others, in a fixed shuffled order. */
function choicesFor(right: string, pool: string[], key: string) {
  const others = [...new Set([...pool, ...COMMON])].filter((p) => p.toLowerCase() !== right.toLowerCase() && bigO(p) !== bigO(right))
  const n = seed(key)
  const picked = [others[n % others.length], others[(n + 3) % others.length]].filter((p, i, a) => p && a.indexOf(p) === i)
  const all = [right, ...picked]
  const turn = n % all.length
  return [...all.slice(turn), ...all.slice(0, turn)]
}

/**
 * A DSA problem in the daily review: the problem in one line, then say both ways out loud in short words:
 * pattern, time and space for the brute force and the better way. No coding here (that's Practice).
 */
export function ProblemCard({ item, recall, allPatterns, onDone }: { item: ReviewItem; recall: Recall; allPatterns: string[]; onDone: (outcome: ReviewOutcome) => void }) {
  const ways = useMemo(() => (recall.brute ? { brute: recall.brute, better: recall.better } : { better: recall.better }) as Partial<Record<RowKey, Way>>, [recall])
  const rows = (Object.keys(ways) as RowKey[]).filter((k) => ways[k])
  const voice = useSpeechRecognition()
  const [phase, setPhase] = useState<"ask" | "answer">("ask")
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})
  // Stuck? used on this card (caps the rating), and the row whose pattern choices are showing now.
  const [stuck, setStuck] = useState(false)
  const [choosing, setChoosing] = useState<RowKey | null>(null)
  // Wrong Stuck? picks, per row: "brute:Hashing".
  const [wrong, setWrong] = useState<string[]>([])
  const [more, setMore] = useState(false)
  const [hint, setHint] = useState(false)
  const [rating, setRating] = useState<1 | 2 | 3 | null>(null)
  const started = useRef(0)

  useEffect(() => {
    started.current = Date.now()
    const seen = Number(localStorage.getItem(HINT_KEY) ?? 0)
    if (seen < 3) {
      localStorage.setItem(HINT_KEY, String(seen + 1))
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this device after mount
      setHint(true)
    }
  }, [])

  const heard = useMemo(() => matchRecall(voice.transcript, ways), [voice.transcript, ways])
  const ticked = (row: RowKey, part: PartKey) => overrides[`${row}.${part}`] ?? heard[row][part]
  const total = rows.length * PARTS.length
  const got = rows.reduce((n, r) => n + PARTS.filter((p) => ticked(r, p)).length, 0)
  const score = got / total
  const touched = voice.transcript.length > 0 || Object.keys(overrides).length > 0
  const raw = touched ? suggestRating(score) : null
  // Stuck? lowers the suggestion: at best Shaky.
  const suggested = raw && stuck ? (Math.min(raw, 2) as 1 | 2) : raw
  const spoken = !voice.listening && voice.transcript.length > 0

  // Stuck? helps with the row you're on: the first one whose pattern isn't ticked yet.
  const stuckRow = rows.find((r) => !ticked(r, "pattern"))
  const choices = choosing ? choicesFor(ways[choosing]!.pattern, allPatterns, item.noteId + choosing) : []

  function pick(c: string) {
    if (!choosing) return
    if (c !== ways[choosing]!.pattern) return setWrong((w) => [...w, `${choosing}:${c}`])
    setOverrides((o) => ({ ...o, [`${choosing}.pattern`]: true }))
    setChoosing(null)
  }

  function toggle(row: RowKey, part: PartKey) {
    setOverrides((o) => ({ ...o, [`${row}.${part}`]: !ticked(row, part) }))
  }

  function reveal() {
    voice.stop()
    setPhase("answer")
  }

  function rate(r: 1 | 2 | 3) {
    if (rating) return
    setRating(r)
    onDone({ rating: r, prompt: `${item.title}: brute force and better way`, score, durationMs: Date.now() - started.current, patternCorrect: ticked("better", "pattern") && !wrong.some((w) => w.startsWith("better:")), testsPassed: null, testsTotal: null })
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target !== document.body || phase !== "ask" || e.key !== " ") return
      e.preventDefault()
      reveal()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const watchOut = recall.watchOut.length ? recall.watchOut[item.reps % recall.watchOut.length] : null
  const summary = (
    <div className="grid gap-2 pt-6 sm:pt-10">
      <p className="text-sm text-muted-foreground">{item.title}</p>
      <h1 className="text-[22px] leading-snug font-medium tracking-tight text-balance">{recall.summary}</h1>
    </div>
  )
  const table = (
    <div className="grid gap-3">
      {rows.map((row) => (
        <div key={row} className="grid grid-cols-[3.75rem_minmax(0,1fr)_auto_auto] items-center gap-2">
          <span className="font-medium">{row === "brute" ? "Brute" : rows.length === 1 ? "Way" : "Better"}</span>
          {PARTS.map((part) => {
            const on = ticked(row, part)
            const value = ways[row]![part]
            return (
              <button
                key={part}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(row, part)}
                className={cn(
                  "group relative flex h-12 min-w-[4.5rem] items-center justify-center rounded-lg px-2.5 text-sm transition-colors",
                  on ? "text-foreground" : "text-muted-foreground",
                  phase === "answer" && "font-medium",
                )}
              >
                <Outline strong={on} />
                <span className="truncate">{phase === "answer" ? (part === "pattern" ? value : pretty(value)) : part}</span>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )

  if (phase === "answer") {
    return (
      <>
        <Stage>
          {summary}
          {table}
          <div className="grid gap-3 leading-relaxed">
            <p>
              <span className="text-muted-foreground">Clue: </span>
              {recall.clue}
            </p>
            {watchOut && (
              <p>
                <span className="text-muted-foreground">Watch out: </span>
                {watchOut}
              </p>
            )}
          </div>
          {recall.keyLines.trim() &&
            (more ? (
              <pre style={SOFT} className="code-block overflow-x-auto font-mono text-[13px] leading-[2.4] sm:text-[14px]">
                <code dangerouslySetInnerHTML={{ __html: colour(recall.keyLines) }} />
              </pre>
            ) : (
              <button type="button" onClick={() => setMore(true)} className={cn(quiet, "-mt-3 -ml-2 w-fit")}>
                More
              </button>
            ))}
        </Stage>
        <Dock>
          <RatingButtons preview={item.preview} suggested={suggested} onRate={rate} disabled={rating !== null} />
        </Dock>
      </>
    )
  }

  // The front: the problem, the empty slots to fill by speaking, and one big mic.
  return (
    <>
      <Stage fill>
        {summary}
        {table}
        {hint && !touched && !stuck && <p className="text-sm text-muted-foreground">Start each row with “brute” or “better”.</p>}
        {choosing ? (
          <div className="mt-auto grid gap-2">
            <p className="text-sm text-muted-foreground">{choosing === "brute" ? "Brute" : "Better"} pattern?</p>
            {choices.map((c) => {
              const no = wrong.includes(`${choosing}:${c}`)
              return (
                <button
                  key={c}
                  type="button"
                  disabled={no}
                  onClick={() => pick(c)}
                  className={cn("group relative flex h-12 items-center px-4 text-left transition-colors", no && "text-muted-foreground line-through")}
                >
                  {!no && <Outline />}
                  {c}
                </button>
              )
            })}
          </div>
        ) : (
          <MicButton voice={voice} className="mt-auto" />
        )}
      </Stage>
      <Dock>
        {spoken || !voice.supported ? (
          <button type="button" className={penButton} onClick={reveal}>
            <Outline strong />
            Show answer
          </button>
        ) : (
          <div className="flex min-h-14 items-center justify-between">
            {!choosing && stuckRow ? (
              <button
                type="button"
                onClick={() => {
                  voice.stop()
                  setStuck(true)
                  setChoosing(stuckRow)
                }}
                className="group relative flex h-12 items-center px-6 text-base font-medium transition-transform active:scale-[0.97]"
              >
                <Outline />
                Stuck?
              </button>
            ) : (
              <span />
            )}
            <button type="button" onClick={reveal} className={quiet}>
              In my head
            </button>
          </div>
        )}
      </Dock>
    </>
  )
}
