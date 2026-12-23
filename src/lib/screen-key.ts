/**
 * Whether a key press is meant for the whole screen (Space shows the answer, 1/2/3 rate, Enter goes on).
 * Not when a key is held down, with Ctrl/Alt/Cmd, while typing, or with a pop-up open.
 * Enter and Space also belong to the button or link you're on, if there is one.
 */
export function isScreenKey(e: KeyboardEvent) {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return false
  const el = e.target instanceof Element ? e.target : null
  if (el?.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=alertdialog], [role=menu]")) return false
  if (document.querySelector("[role=dialog], [role=alertdialog]")) return false
  return !((e.key === "Enter" || e.key === " ") && el?.closest("a, button, summary, [role=button]"))
}
