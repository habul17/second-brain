/**
 * Words that haven't reached the server yet, kept on this device until they do.
 * The key holds the page's id (a new page has one from the start) and ends in the user's id, so deleting the account clears them too.
 */
const PREFIX = "page-draft:"
const key = (userId: string, pageId: string) => `${PREFIX}${pageId}:${userId}`

/**
 * `known`: the versions of the page this device had seen or sent (see page-version.ts).
 * `fresh`: a new page that isn't saved yet, and the folder it was started in.
 */
export type PageDraft = { title: string; body: string; known: string[]; fresh?: { folderId: string | null } }

/** False: this device has no room for it, or doesn't allow it. */
export function keepDraft(userId: string, pageId: string, draft: PageDraft): boolean {
  if (!userId) return false
  try {
    localStorage.setItem(key(userId, pageId), JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

/** The server has these words now. With `only`, a draft with other words (the page was opened again meanwhile) stays. */
export function dropDraft(userId: string, pageId: string, only?: { body: string }) {
  if (!userId) return
  try {
    if (only && readDraft(userId, pageId)?.body !== only.body) return
    localStorage.removeItem(key(userId, pageId))
  } catch {}
}

export function readDraft(userId: string, pageId: string): PageDraft | null {
  if (!userId) return null
  try {
    const d = JSON.parse(localStorage.getItem(key(userId, pageId)) ?? "null")
    return typeof d?.title === "string" && typeof d?.body === "string" && Array.isArray(d.known) ? d : null
  } catch {
    return null
  }
}

/** New pages from last time that were never saved (or only the answer got lost), with the id each one gets. */
export function newPageDrafts(userId: string): (PageDraft & { id: string })[] {
  if (!userId) return []
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX) && k.endsWith(`:${userId}`))
      .map((k) => k.slice(PREFIX.length, -userId.length - 1))
      .flatMap((id) => {
        const d = readDraft(userId, id)
        return d?.fresh ? [{ ...d, id }] : []
      })
  } catch {
    return []
  }
}
