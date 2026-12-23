/**
 * Formulas in pages and cards: $x^2$ inside a line, $$x^2$$ on its own.
 * Money stays money: "$5 and $10" is not a formula (no space just inside a $, no digit right after the closing $).
 */
const FORMULA = /\$\$([\s\S]+?)\$\$|\$(\S(?:[^$\n]*?\S)?)\$(?!\d)/g

export type Piece = { text: string } | { tex: string; display: boolean }

/** Plain text split into words and formulas (cards). */
export function splitMath(text: string): Piece[] {
  const out: Piece[] = []
  let at = 0
  for (const m of text.matchAll(FORMULA)) {
    const tex = (m[1] ?? m[2]).trim()
    if (!tex) continue
    if (m.index > at) out.push({ text: text.slice(at, m.index) })
    out.push({ tex, display: m[1] !== undefined })
    at = m.index + m[0].length
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}

/** Changes Markdown outside code (``` blocks and `code`). */
function outsideCode(md: string, fn: (text: string) => string) {
  const lines = md.split("\n")
  const out: string[] = []
  let text: string[] = []
  let fence: string | null = null
  const flush = () => {
    if (!text.length) return
    out.push(
      text
        .join("\n")
        .split(/((?<!\\)`+[^`]*?`+)/)
        .map((part, i) => (i % 2 ? part : fn(part)))
        .join(""),
    )
    text = []
  }
  for (const line of lines) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence) {
      out.push(line)
      if (mark && mark[0] === fence[0] && mark.length >= fence.length) fence = null
    } else if (mark) {
      flush()
      fence = mark
      out.push(line)
    } else text.push(line)
  }
  flush()
  return out.join("\n")
}

/** Changes the inside of each formula in Markdown, leaving code alone. */
export function mapMath(md: string, fn: (tex: string) => string) {
  if (!md.includes("$")) return md
  return outsideCode(md, (part) => part.replace(FORMULA, (_, block?: string, inline?: string) => (block !== undefined ? `$$${fn(block)}$$` : `$${fn(inline!)}$`)))
}

/** The editor adds \ before \ * _ [ ] ~ ` and writes < > & as &lt; &gt; &amp;: undo that inside formulas when saving. */
export const mathFromEditor = (md: string) =>
  mapMath(md, (tex) => tex.replace(/\\([\\`*_[\]~])/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"))

/** So the editor reads a formula's \ * _ as they are (not as bold or italics) when it opens a page. */
export const mathToEditor = (md: string) => mapMath(md, (tex) => tex.replace(/[\\`*_[\]~]/g, "\\$&"))

/** A picture on the web, also one that is a link. */
const PICTURE = /\[!\[[^\]\n`]*\]\(https?:[^)\n`]+\)\]\([^)\n`]+\)|!\[[^\]\n`]*\]\(https?:[^)\n`]+\)/g

/** A page's Markdown as the editor should read it. What the editor has no block for (formulas, web pictures, numbered to-dos) stays as its own words, so editing never loses it. */
export const toEditor = (md: string) =>
  outsideCode(mathToEditor(md), (t) => t.replace(PICTURE, "`$&`").replace(/^(\s*\d+[.)]\s+)\[([ xX])\](?=\s)/gm, "$1\\[$2\\]"))

/** And back, when saving. */
export const fromEditor = (md: string) =>
  mathFromEditor(md.replace(new RegExp("`(" + PICTURE.source + ")`", "g"), "$1").replace(/^(\s*\d+[.)]\s+)\\\[([ xX])\\\](?=\s)/gm, "$1[$2]"))
