/** The last 3 pages opened on this phone, for the empty search box. Kept on the phone only. */
const KEY = "recent-pages"
const MAX = 3

export type RecentPage = { id: string; title: string }

export function recentPages(): RecentPage[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(list) ? list.filter((p): p is RecentPage => typeof p?.id === "string" && typeof p?.title === "string").slice(0, MAX) : []
  } catch {
    return []
  }
}

export function rememberPage(id: string, title: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([{ id, title }, ...recentPages().filter((p) => p.id !== id)].slice(0, MAX)))
  } catch {}
}

export function forgetPage(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(recentPages().filter((p) => p.id !== id)))
  } catch {}
}
