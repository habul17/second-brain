import "server-only"
import { and, eq, isNull, sql } from "drizzle-orm"
import { db } from "@/db"
import { folders, pages } from "@/db/schema"
import { assertRoom, PageError } from "@/server/pages"

/** A safety cap for one Library, while Import is free for everyone. */
const MAX_LIBRARY_PAGES = 20_000

/** The import's own folder at the top of the Library. A second "My vault" becomes "My vault 2". */
export async function startImport(userId: string, name: string) {
  const top = await db
    .select({ name: folders.name })
    .from(folders)
    .where(and(eq(folders.userId, userId), isNull(folders.parentId)))
  const taken = new Set(top.map((f) => f.name.toLowerCase()))
  let unique = name
  for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${name.slice(0, 76)} ${n}`
  const [folder] = await db.insert(folders).values({ userId, parentId: null, name: unique }).returning({ id: folders.id, name: folders.name })
  return folder
}

/**
 * One batch of pages. Each page carries its folder path inside the import's folder; missing folders are made here.
 * Each page has an id made in the browser. If a batch was saved but the reply got lost, trying it again skips those pages, so it never makes copies.
 */
export async function importPages(userId: string, rootId: string, items: { id: string; path: string[]; title: string; body: string }[]) {
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ id: string; parentId: string | null; name: string }>(sql`
      with recursive inside as (
        select id, parent_id, name from folders where id = ${rootId} and user_id = ${userId}
        union
        select f.id, f.parent_id, f.name from folders f join inside i on f.parent_id = i.id
      )
      select id, parent_id as "parentId", name from inside
    `)
    if (!rows.some((r) => r.id === rootId)) throw new PageError("The import's folder was deleted.")

    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(pages).where(eq(pages.userId, userId))
    if (n + items.length > MAX_LIBRARY_PAGES) throw new PageError("Your Library is full.")
    await assertRoom(userId, items.reduce((n, i) => n + Buffer.byteLength(i.body), 0), tx)

    const key = (parentId: string, name: string) => `${parentId}/${name}`
    const known = new Map(rows.filter((r) => r.parentId).map((r) => [key(r.parentId!, r.name), r.id]))

    const values = []
    for (const item of items) {
      let at = rootId
      for (const name of item.path) {
        let next = known.get(key(at, name))
        if (!next) {
          ;[{ id: next }] = await tx.insert(folders).values({ userId, parentId: at, name }).returning({ id: folders.id })
          known.set(key(at, name), next)
        }
        at = next
      }
      values.push({ id: item.id, userId, folderId: at, title: item.title, body: item.body })
    }
    if (values.length) await tx.insert(pages).values(values).onConflictDoNothing({ target: pages.id })
    return { id: rootId }
  })
}
