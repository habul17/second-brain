"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { isScreenKey } from "@/lib/screen-key"
import { cn } from "cn"
import type { Recall, Way } from "@/db/schema"
import { PageTitle, PenButton, QuietButton } from "@/components/kit"
import { Outline } from "@/components/scribbles"
import { colour, SOFT } from "@/lib/code-colour"
import { suggestRating } from "@/lib/keypoints"
import { bigO, matchRecall, PARTS, type PartKey, type RowKey } from "@/lib/recall-match"
import { useSpeechRecognition } from "@/lib/speech-recognition"
import type { ReviewItem } from "@/server/review"
import { Dock, MicButton, QuietChoices, RatingButtons, Stage, useOnce, useTapAnywhere } from "./parts"
import type { ReviewOutcome } from "./review-session"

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
export function ProblemCard({ item, recall, allPatterns, onReveal, onDone }: { item: ReviewItem; recall: Recall; allPatterns: string[]; onReveal?: () => void; onDone: (outcome: ReviewOutcome) => void }) {
  const ways = useMemo(() => (recall.brute ? { brute: recall.brute, better: recall.better } : { better: recall.better }) as Partial<Record<RowKey, Way>>, [recall])
  const rows = (Object.keys(ways) as RowKey[]).filter((k) => ways[k])
  const voice = useSpeechRecognition()
  const tapped = useTapAnywhere()
  const [phase, setPhase] = useState<"ask" | "answer">("ask")
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})
  // Stuck? used on this card (caps the rating), and the row whose pattern choices are showing now.
  const [stuck, setStuck] = useState(false)
  const [choosing, setChoosing] = useState<RowKey | null>(null)
  // Wrong Stuck? picks, per row: "brute:Hashing".
  const [wrong, setWrong] = useState<string[]>([])
  const [more, setMore] = useState(false)
  const [rating, setRating] = useState<1 | 2 | 3 | null>(null)
  const started = useRef(0)

  useEffect(() => {
    started.current = Date.now()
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
  // On Home the question can sit there for hours: the clock starts when you do.
  useOnce(voice.listening || stuck || touched || phase !== "ask", () => {
    if (onReveal) started.current = Date.now()
  })
  useOnce(phase !== "ask", onReveal)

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
      if (e.target !== document.body || phase !== "ask" || e.key !== " " || !isScreenKey(e)) return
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
      <PageTitle>{recall.summary}</PageTitle>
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
              <pre style={SOFT} className="code-block overflow-x-auto font-mono text-sm leading-[2.4]">
                <code dangerouslySetInnerHTML={{ __html: colour(recall.keyLines) }} />
              </pre>
            ) : (
              <QuietButton onClick={() => setMore(true)} className="-mt-3">
                More
              </QuietButton>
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
        {choosing ? (
          <div className="mt-auto grid gap-2">
            <p className="text-sm text-muted-foreground">{choosing === "brute" ? "Brute" : "Better"} pattern?</p>
            {choices.map((c) => {
              const no = wrong.includes(`${choosing}:${c}`)
              return (
                <PenButton key={c} disabled={no} onClick={() => pick(c)} className={cn("justify-start", no && "line-through")}>
                  {c}
                </PenButton>
              )
            })}
          </div>
        ) : (
          <MicButton voice={voice} info={rows.length === 1 ? "Say the pattern, time and space." : "Start each row with “brute” or “better”. Then say its pattern, time and space."} className="mt-auto" />
        )}
      </Stage>
      <Dock>
        {spoken || !voice.supported ? (
          <PenButton main wide="phone" onClick={reveal}>
            Show answer
          </PenButton>
        ) : (
          <QuietChoices show={tapped || stuck || !!voice.error}>
            {!choosing && stuckRow ? (
              <PenButton
                onClick={() => {
                  voice.stop()
                  setStuck(true)
                  setChoosing(stuckRow)
                }}
              >
                Stuck?
              </PenButton>
            ) : (
              <span />
            )}
            <QuietButton onClick={reveal}>
              In my head
            </QuietButton>
          </QuietChoices>
        )}
      </Dock>
    </>
  )
}
