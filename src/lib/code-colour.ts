import type { CSSProperties } from "react"
import { highlight } from "sugar-high"

// Soft colours so the parts stand apart: words like if and return in blue, types in green, numbers in gold.
// Set on the <pre> itself: .code-block sets its own colours.
export const SOFT = { "--sh-keyword": "oklch(0.8 0.09 250)", "--sh-class": "oklch(0.85 0.09 85)", "--sh-type": "oklch(0.84 0.08 165)" } as CSSProperties

/**
 * Highlighted HTML. Lines that belong together sit close; between groups there is exactly one empty line
 * (two or more, or lines of only spaces, become one). sugar-high reads C++ types like int as plain names; colour them as types.
 */
export function colour(code: string) {
  const grouped = code.replace(/\n[ \t]*(?:\n[ \t]*)+\n/g, "\n\n").replace(/^\s*\n|\s+$/g, "")
  return highlight(grouped).replace(
    /<span class="sh__token--identifier" style="color:var\(--sh-identifier\)">(int|vector|bool|string|char|long|void|double|float|auto|size_t|unordered_map|map|set|unordered_set|pair|queue|stack|deque)<\/span>/g,
    '<span style="color:var(--sh-type)">$1</span>',
  )
}
