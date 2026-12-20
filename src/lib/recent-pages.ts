/** The last 3 pages opened on this phone, for the empty search box. Kept on the phone only, per account. */
const MAX = 3
const key = (userId: string) => `recent-pages:${userId}`

export type RecentPage = { id: string; title: string }

export function recentPages(userId: string): RecentPage[] {
  if (!userId) return []
  try {
    // The first version kept one list for everyone on the phone: drop it.
    localStorage.removeItem("recent-pages")
    const list: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? "[]")
    return Array.isArray(list) ? list.filter((p): p is RecentPage => typeof p?.id === "string" && typeof p?.title === "string").slice(0, MAX) : []
  } catch {
    return []
  }
}

export function rememberPage(userId: string, id: string, title: string) {
  if (!userId) return
  try {
    localStorage.setItem(key(userId), JSON.stringify([{ id, title }, ...recentPages(userId).filter((p) => p.id !== id)].slice(0, MAX)))
  } catch {}
}

export function forgetPage(userId: string, id: string) {
  if (!userId) return
  try {
    localStorage.setItem(key(userId), JSON.stringify(recentPages(userId).filter((p) => p.id !== id)))
  } catch {}
}
