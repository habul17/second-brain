import { noZeros } from "@/lib/clean-text"

/**
 * A short mark for a page's words. The writer sends the marks of the versions it has seen,
 * so the server can tell when the page was changed somewhere else in between.
 */
export function versionOf(page: { title: string; body: string }) {
  // Zero characters are never stored (lib/clean-text.ts), so they don't count here either.
  const text = `${noZeros(page.title)}\u0000${noZeros(page.body)}`
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
