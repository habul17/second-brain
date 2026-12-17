/** The parts a note is read in, and about how long each takes. Shared by the note page (server) and the reader. */
export type PartKey = "understand" | "animate" | "code" | "say"

export const PART_LABEL: Record<PartKey, string> = {
  understand: "Understand",
  animate: "Animate",
  code: "Code",
  say: "Say it",
}

interface Readable {
  kind: string
  statement: string
  understand: string
  animate: unknown[]
  code: { code: string }[]
  solution: string
  sayIt: string
}

/** The note's parts, empty ones skipped. A note ends on Say it (no Test part: reviews do the testing). */
export function partsOf(note: Readable): PartKey[] {
  const parts: PartKey[] = []
  if (note.understand.trim() || note.statement.trim()) parts.push("understand")
  if (note.animate.length) parts.push("animate")
  if (note.code.length || note.solution.trim()) parts.push("code")
  if (note.sayIt.trim()) parts.push("say")
  return parts.length ? parts : ["understand"]
}

const words = (t: string) => t.split(/\s+/).filter(Boolean).length

/** Rough minutes for one part (at least 1). */
export function partMinutes(note: Readable, key: PartKey) {
  const secs = {
    understand: ((words(note.statement) + words(note.understand)) / 200) * 60,
    animate: note.animate.length * 8,
    code: note.code.reduce((n, c) => n + c.code.split("\n").length, 0) * 4 + note.solution.split("\n").length * 2,
    say: (words(note.sayIt) / 130) * 60 * 2,
  }[key]
  return Math.max(1, Math.round(secs / 60))
}

/** Minutes to read from part `from` to the end. */
export function minutesLeft(note: Readable, from = 0) {
  return partsOf(note)
    .slice(from)
    .reduce((n, k) => n + partMinutes(note, k), 0)
}
