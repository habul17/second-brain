/**
 * Finds lines in a page that could become cards. No AI: three plain rules.
 *  1. "Word: meaning"                  → front "Word", back "meaning". "Word<Tab>meaning" too (Quizlet's copy).
 *  2. A line ending in "?" or ":"      → front is that line, back is the line or bullets right under it.
 *  3. A line with **bold** words       → front is the line with them hidden ("___"), back is the bold words.
 * Nothing becomes a card on its own: the user picks from what this finds.
 */

export type FoundCard = { key: string; front: string; back: string }

const MAX_TERM_WORDS = 6
const MAX_TERM_CHARS = 60
const MAX_FRONT = 200
const MAX_BACK = 200
const MAX_BULLETS = 5
const MAX_BOLD_WORDS = 4
const MAX_LINE = 1500

/** Lines that start with these are labels, not things to learn (Notion adds several to every page). */
const LABELS = new Set(
  [
    "note", "notes", "nb", "example", "examples", "e.g", "eg", "for example", "tip", "tips", "hint", "todo", "to do", "to-do",
    "date", "created", "created at", "created time", "created by", "last edited", "last edited time", "last edited by",
    "updated", "modified", "tags", "tag", "status", "source", "sources", "link", "links", "url", "author", "by", "type",
    "category", "categories", "owner", "assignee", "due", "priority", "property", "properties", "ref", "refs",
    "reference", "references", "see", "see also", "warning", "important", "remember", "summary", "tl;dr", "tldr",
    "q", "a", "question", "answer", "ans", "edit", "update", "ps", "p.s",
  ],
)

/** Markdown marks off, for what the card shows. */
export function plain(text: string) {
  // Formulas keep their \ * _ { }: set them aside while the rest is cleaned.
  const formulas: string[] = []
  const kept = text.replace(/\$\$[\s\S]+?\$\$|\$\S(?:[^$\n]*?\S)?\$(?!\d)/g, (f) => `\u0000${formulas.push(f) - 1}\u0000`)
  return clean(kept).replace(/\u0000(\d+)\u0000/g, (_, i: string) => formulas[Number(i)])
}

function clean(text: string) {
  // The writer saves a typed "_" as "\\_" and "&" as "&amp;": the first are set aside until the marks are off, the second come back last.
  const typed: string[] = []
  return text
    .replace(/\\([\\`*_{}[\]()#+\-.!|:>~<])/g, (_, c: string) => `\u0001${typed.push(c) - 1}\u0001`)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "") // pictures
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2") // [[Page|shown name]]
    .replace(/\[\[([^\]]+)\]\]/g, "$1") // [[Page]]
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // [text](link)
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])\*(?!\s)([^*]+?)\*(?!\w)/g, "$1$2")
    .replace(/(^|[^\w])_(?!\s)([^_]+?)_(?!\w)/g, "$1$2")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\u0001(\d+)\u0001/g, (_, i: string) => typed[Number(i)])
    .replace(/\s+/g, " ")
    .trim()
}

/** The same card written twice (or already made by hand) is found once. */
export const cardKey = (front: string) =>
  front
    .toLowerCase()
    .replace(/_{3}/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}+#]+/gu, " ")
    .trim()

type Line = {
  /** The text without its list mark or quote mark. */
  text: string
  /** Spaces before a list mark (deeper bullets have more); -1 when the line isn't a bullet. */
  bullet: number
  /** Not something to learn from: a heading, to-do, table row, code, or empty. */
  skip: boolean
  blank: boolean
}

function readLines(markdown: string): Line[] {
  const out: Line[] = []
  let inCode = false
  let lines = markdown.replace(/\r\n?/g, "\n").split("\n")
  // Settings lines at the top ("frontmatter").
  if (lines[0]?.trim() === "---" && /^[\w"'-][^:]*:/.test(lines[1] ?? "")) {
    const end = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l))
    if (end > 0) lines = lines.slice(end + 1)
  }
  for (const raw of lines) {
    if (/^\s*(```|~~~)/.test(raw)) {
      inCode = !inCode
      out.push({ text: "", bullet: -1, skip: true, blank: false })
      continue
    }
    if (inCode) {
      out.push({ text: "", bullet: -1, skip: true, blank: false })
      continue
    }
    if (!raw.replace(/&nbsp;/g, "").trim()) {
      out.push({ text: "", bullet: -1, skip: true, blank: true })
      continue
    }
    let text = raw.replace(/^\s*(>\s?)+/, "")
    const list = /^(\s*)(?:[-*+]|\d+[.)])\s+/.exec(text)
    const bullet = list ? list[1].replace(/\t/g, "  ").length : -1
    if (list) text = text.slice(list[0].length)
    const skip =
      raw.length > MAX_LINE || // far longer than any card, and slow to look through
      /^\s*#{1,6}\s/.test(text) || // headings never make cards
      /^\[[ xX]\]\s/.test(text) || // to-dos
      /^\s*\|/.test(text) || // table rows
      /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(text) // lines across the page
    out.push({ text: text.trim(), bullet, skip, blank: false })
  }
  return out
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length
const hasLetter = (s: string) => /\p{L}/u.test(s)

/** A short name on the left of "Word: meaning", or the lead-in of "Signs of flu:". */
function isTerm(term: string, maxWords = MAX_TERM_WORDS) {
  const t = term.toLowerCase().replace(/[.\s]+$/, "")
  return (
    hasLetter(t) &&
    words(t) <= maxWords &&
    t.length <= MAX_TERM_CHARS &&
    !LABELS.has(t) &&
    !/^(step|part|chapter|section|day|week|lesson|unit|page)\s*\d+/.test(t) && // "Step 1: open the app" needs the steps around it
    !/^https?$/.test(t)
  )
}

/** The answer right under line i: its deeper bullets, the list that follows, or the next line. Null if none (or too long). */
function answerUnder(lines: Line[], i: number): { back: string; used: number[] } | null {
  const me = lines[i]
  let j = i + 1
  // A bullet's answer is the bullets under it; a line's answer may follow one empty line (the writer saves that as three).
  if (me.bullet < 0) while (j <= i + 3 && lines[j]?.blank) j++
  const first = lines[j]
  if (!first || first.skip) return null
  if (first.bullet >= 0 && (me.bullet < 0 || first.bullet > me.bullet)) {
    const items: string[] = []
    const used: number[] = []
    const depth = first.bullet
    for (let k = j; k < lines.length; k++) {
      const l = lines[k]
      if (l.skip || l.bullet < 0 || l.bullet < depth || (me.bullet >= 0 && l.bullet <= me.bullet)) break
      if (l.bullet > depth) return null // bullets inside bullets: too much for one card
      items.push(plain(l.text))
      used.push(k)
    }
    if (!items.length || items.length > MAX_BULLETS || items.some((t) => !t)) return null
    const back = items.length === 1 ? items[0] : items.map((t) => `• ${t}`).join("\n")
    return back.length <= MAX_BACK * 2 ? { back, used } : null
  }
  if (me.bullet >= 0 || first.bullet >= 0) return null
  const back = plain(first.text).replace(/^(a|answer|ans)\s*[:.)-]\s*/i, "")
  // Another question isn't the answer.
  return back && !back.endsWith("?") && back.length <= MAX_BACK ? { back, used: [j] } : null
}

/** "Word: meaning". In a bulleted list also "Word — meaning" (in a sentence, a dash is just a pause). */
function termCard(shown: string, bullet: boolean): { front: string; back: string } | null {
  const m = (bullet ? /^(.+?)(?::\s+|\s+[—–-]\s+)(.+)$/ : /^(.+?):\s+(.+)$/).exec(shown)
  if (!m) return null
  const front = m[1].trim()
  const back = m[2].trim()
  if (!isTerm(front) || !back || back.length > MAX_BACK || /^https?:\/\//.test(back)) return null
  return { front, back }
}

/** "The **heart** pumps blood" → "The ___ pumps blood" / "heart". */
function boldCard(text: string): { front: string; back: string } | null {
  const bold = [...text.matchAll(/(\*\*|__)(.+?)\1/g)].map((m) => plain(m[2]))
  if (!bold.length || bold.some((b) => !b || words(b) > MAX_BOLD_WORDS || /:$/.test(b))) return null
  // A stand-in the Markdown clean-up can't touch, then the blank.
  const front = plain(text.replace(/(\*\*|__)(.+?)\1/g, " \u2063 "))
    .replace(/\u2063/g, "___")
    .replace(/\s+([.,;:!?)])/g, "$1")
  if (front.endsWith("?") || front.length > MAX_FRONT) return null
  // The rest of the line has to say something: "**Mitochondria**" alone is a heading, not a card.
  if (words(front.replace(/_{3}/g, "")) < 2) return null
  return { front, back: bold.join(", ") }
}

/** Every line that could become a card, in page order, each once. */
export function findCards(markdown: string): FoundCard[] {
  const lines = readLines(markdown)
  const used = new Set<number>()
  const found: FoundCard[] = []
  const seen = new Set<string>()
  const add = (front: string, back: string) => {
    const key = cardKey(front)
    if (!key || seen.has(key) || cardKey(back) === key) return
    seen.add(key)
    found.push({ key, front, back })
  }

  lines.forEach((line, i) => {
    if (line.skip || used.has(i)) return
    const text = line.text
    const shown = plain(text)

    // 2. A question, or a lead-in like "Signs of flu:", with its answer under it.
    if (shown.endsWith("?") || shown.endsWith(":")) {
      const front = shown.replace(/^(q|question)\s*[:.)-]\s*/i, "").replace(/:$/, "")
      const leadIn = shown.endsWith(":")
      const ok = leadIn ? isTerm(front, 8) : hasLetter(front) && front.length <= MAX_FRONT
      const answer = ok ? answerUnder(lines, i) : null
      if (!answer) return
      answer.used.forEach((k) => used.add(k))
      return add(front, answer.back)
    }

    // 1. "Word<Tab>meaning": how Quizlet (and spreadsheets) copy a set. The tab is the split, so the word can be longer.
    const tabbed = /^([^\t]+?)\t+([^\t].*)$/.exec(text)
    if (tabbed) {
      const front = plain(tabbed[1])
      const back = plain(tabbed[2])
      if (hasLetter(front) && front.length <= MAX_FRONT && back && back.length <= MAX_BACK) return add(front, back)
    }

    // 1. "Word: meaning".
    const term = termCard(shown, line.bullet >= 0)
    if (term) return add(term.front, term.back)

    // 3. Bold words, hidden.
    const bold = boldCard(text)
    if (bold) add(bold.front, bold.back)
  })
  return found
}
