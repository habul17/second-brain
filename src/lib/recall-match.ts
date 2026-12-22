/**
 * Ticks the parts of a problem's recall (pattern, time, space for each way) as they're heard.
 * Speech-to-text is messy: "O of n", "n squared", "constant", "hash map" all need to land.
 */
import type { Way } from "@/db/schema"
import { matchKeyPoints } from "@/lib/keypoints"

export type RowKey = "brute" | "better"
export type PartKey = "pattern" | "time" | "space"
export const PARTS: PartKey[] = ["pattern", "time", "space"]

// Checked in this order, and each match is blanked out, so "n log n" is never also read as "log n".
const BIG_O: [RegExp, string][] = [
  [/\b(?:o (?:of )?)?(?:the )?max(?:imum)? (?:of )?(?:n (?:and |or )?m|m (?:and |or )?n)\b/g, "max"],
  [/\b(?:o (?:of )?)?n ?\*? ?log ?n\b|\blinearithmic\b/g, "nlogn"],
  [/\b(?:o (?:of )?)?log ?n\b|\blogarithmic\b/g, "logn"],
  [/\b(?:o (?:of )?)?n ?(?:\^ ?2|squared)|\bn ?\* ?n\b|\bn times n\b|\bquadratic\b/g, "n^2"],
  [/\b(?:o (?:of )?)?n ?(?:\^ ?3|cubed)|\bcubic\b/g, "n^3"],
  [/\b(?:o (?:of )?)?2 ?\^ ?n\b|\bexponential\b/g, "2^n"],
  [/\b(?:o (?:of )?)?(?:n ?\+ ?m|n plus m|m ?\+ ?n|m plus n)\b/g, "n+m"],
  [/\b(?:o (?:of )?)?(?:n ?\* ?m|m ?\* ?n|n times m|m times n|n into m|m into n)\b/g, "nm"],
  [/\bo (?:of )?n\b|\blinear\b|\border n\b/g, "n"],
  [/\bo (?:of )?1\b|\bconstant\b/g, "1"],
]

function normalise(text: string) {
  return ` ${text
    .toLowerCase()
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/×/g, "*")
    .replace(/\*\*/g, "")
    .replace(/[()[\],.;:!?`]/g, " ")
    .replace(/\bbig\s*-?\s*o\b/g, " o ")
    .replace(/\bone\b/g, "1")
    .replace(/\btwo\b/g, "2")
    .replace(/\s+/g, " ")} `
}

interface Found {
  key: string
  at: number
  label: "time" | "space" | null
}

/** Every Big-O said, in order, each with "time" or "space" when the speaker named it next to it. */
function complexities(text: string): Found[] {
  let s = normalise(text)
  const found: Found[] = []
  for (const [re, key] of BIG_O) {
    s = s.replace(re, (m, ...rest) => {
      const at = rest[rest.length - 2] as number
      found.push({ key, at, label: null })
      return " ".repeat(m.length)
    })
  }
  found.sort((a, b) => a.at - b.at)
  const words = [...s.matchAll(/[a-z0-9^+*]+/g)].map((m) => ({ w: m[0], at: m.index }))
  for (const f of found) {
    // "O(n) time" (the next word) wins; else "time is O(n)" (one of the two words before).
    const next = words.find((x) => x.at > f.at)
    const before = words.filter((x) => x.at < f.at).slice(-2)
    const named = (w?: string) => (w === "time" || w === "space" ? w : null)
    f.label = named(next?.w) ?? named(before.at(-1)?.w) ?? named(before.at(-2)?.w)
  }
  return found
}

/** The canonical Big-O of a written value like "O(n^2)" or "O(n log n)". */
export function bigO(value: string) {
  return complexities(value)[0]?.key ?? normalise(value).trim()
}

// Words people say for a pattern, beyond its name. A pattern whose name contains the first word gets all of them.
const SAID_AS: [RegExp, string[]][] = [
  [/hash/, ["hash", "hashmap", "hash map", "hash set", "hashset", "hash table", "dictionary", "unordered map", "unordered set", "frequency map"]],
  [/two pointer|read and write|write pointer/, ["two pointer", "2 pointer", "pointers", "left and right"]],
  [/nested|brute|every pair/, ["nested loop", "two loops", "2 loops", "double loop", "every pair", "all pairs", "each pair", "nested for"]],
  [/sliding window/, ["sliding window", "window"]],
  [/binary search/, ["binary search", "halve", "halving"]],
  [/sort/, ["sort", "sorting", "sorted"]],
  [/prefix/, ["prefix sum", "prefix", "running sum"]],
  [/stack/, ["stack"]],
  [/heap|priority/, ["heap", "priority queue"]],
  [/bfs|breadth/, ["bfs", "breadth first"]],
  [/dfs|depth/, ["dfs", "depth first"]],
  [/dynamic|\bdp\b/, ["dynamic programming", "dp", "memo", "memoization", "tabulation"]],
  [/greedy/, ["greedy"]],
  [/bit/, ["bit", "xor", "bitwise"]],
]

/** "Counting groups + read and write pointers" is two names for one way: saying either one counts. */
function saysPattern(segment: string, pattern: string) {
  return pattern.split(/\s\+\s/).some((name) => saysName(segment, name))
}

function saysName(segment: string, pattern: string) {
  if (matchKeyPoints(segment, [pattern])[0]) return true
  const p = pattern.toLowerCase()
  const said = ` ${segment.toLowerCase().replace(/-/g, " ").replace(/\s+/g, " ")} `
  return SAID_AS.some(([name, words]) => name.test(p) && words.some((w) => said.includes(` ${w}`)))
}

const MARKERS: [RegExp, RowKey][] = [
  [/\b(?:brute|naive|simplest|slow)\b/g, "brute"],
  [/\b(?:better|optimal|optimi[sz]ed|faster|improve)\b/g, "better"],
]

/** Splits what was said into the brute part and the better part, by the words "brute" and "better". */
function rows(transcript: string): Record<RowKey, string> {
  const text = transcript.toLowerCase()
  const marks = MARKERS.flatMap(([re, row]) => [...text.matchAll(re)].map((m) => ({ row, at: m.index })))
    .sort((a, b) => a.at - b.at)
  // Nobody said "brute" or "better": the whole answer counts for both rows.
  if (!marks.length) return { brute: text, better: text }
  const out: Record<RowKey, string> = { brute: "", better: "" }
  marks.forEach((m, i) => {
    out[m.row] += " " + text.slice(m.at, marks[i + 1]?.at ?? text.length)
  })
  // Before the first word ("Nested loops is the brute force", or an answer that only names "better"): the brute way.
  out.brute += " " + text.slice(0, marks[0].at)
  return out
}

/** For each way and part: was it said? */
export function matchRecall(transcript: string, ways: Partial<Record<RowKey, Way | null>>) {
  // Only one way: everything said is about it, whatever it was called.
  const whole = transcript.toLowerCase()
  const said = ways.brute && ways.better ? rows(transcript) : { brute: whole, better: whole }
  const result: Record<RowKey, Record<PartKey, boolean>> = {
    brute: { pattern: false, time: false, space: false },
    better: { pattern: false, time: false, space: false },
  }
  for (const row of ["brute", "better"] as const) {
    const way = ways[row]
    if (!way) continue
    const seg = said[row]
    const found = complexities(seg)
    const has = (key: string, label: "time" | "space") => found.some((f) => f.key === key && (f.label === label || f.label === null))
    result[row] = { pattern: saysPattern(seg, way.pattern), time: has(bigO(way.time), "time"), space: has(bigO(way.space), "space") }
  }
  return result
}
