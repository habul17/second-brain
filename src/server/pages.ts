import "server-only"
import { and, asc, count, eq, inArray, sql } from "drizzle-orm"
import { db } from "@/db"
import { folders, pageCards, pages } from "@/db/schema"
import { versionOf } from "@/lib/page-version"

export type LibraryFolder = { id: string; parentId: string | null; name: string }
export type LibraryPage = { id: string; folderId: string | null; title: string; cards: number }
export type Page = typeof pages.$inferSelect

export class PageError extends Error {}

/** Every folder and page (titles only), for the Library tree. */
export async function listLibrary(userId: string) {
  const [folderRows, pageRows, cardRows] = await Promise.all([
    db.select({ id: folders.id, parentId: folders.parentId, name: folders.name }).from(folders).where(eq(folders.userId, userId)),
    db.select({ id: pages.id, folderId: pages.folderId, title: pages.title }).from(pages).where(eq(pages.userId, userId)),
    // Cards per page, so a delete can say how many cards go with it.
    db.select({ pageId: pageCards.pageId, n: count() }).from(pageCards).where(eq(pageCards.userId, userId)).groupBy(pageCards.pageId),
  ])
  const cards = new Map(cardRows.map((r) => [r.pageId, r.n]))
  return {
    folders: folderRows as LibraryFolder[],
    pages: pageRows.map((p): LibraryPage => ({ ...p, cards: cards.get(p.id) ?? 0 })),
  }
}

/** Every folder (names only), for a page's Move list. */
export async function listFolders(userId: string): Promise<LibraryFolder[]> {
  return db.select({ id: folders.id, parentId: folders.parentId, name: folders.name }).from(folders).where(eq(folders.userId, userId))
}

export async function getPage(userId: string, pageId: string) {
  const [page] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.id, pageId), eq(pages.userId, userId)))
  return page ?? null
}

/** Page title (lowercase) → id, so [[Page title]] links open the page. */
export async function pageLinkMap(userId: string) {
  const rows = await db.select({ id: pages.id, title: pages.title }).from(pages).where(eq(pages.userId, userId))
  const map: Record<string, string> = {}
  for (const r of rows) {
    const title = r.title.trim().toLowerCase()
    // hasOwn: a page called "Constructor" is a page, not JavaScript's own `constructor`.
    if (!Object.hasOwn(map, title)) map[title] = r.id
  }
  return map
}

/** Every page title, A–Z, for the [[ link menu. */
export async function pageTitles(userId: string) {
  const rows = await db.select({ title: pages.title }).from(pages).where(eq(pages.userId, userId)).orderBy(asc(pages.title))
  return [...new Set(rows.map((r) => r.title.trim()).filter(Boolean))]
}

/** A safety cap on what one Library can hold, far above real use, so nobody can fill the database for everyone. */
const MAX_BYTES = { guest: 5_000_000, account: 50_000_000 }

/** Refuses `adding` more bytes when they wouldn't fit. */
export async function assertRoom(userId: string, adding: number, on: Pick<typeof db, "execute"> = db) {
  if (adding <= 0) return
  const { rows } = await on.execute<{ used: string; guest: boolean | null }>(sql`
    select (select coalesce(sum(octet_length(body)), 0) from pages where user_id = ${userId}) as used,
      (select is_anonymous from "user" where id = ${userId}) as guest
  `)
  const { used, guest } = rows[0]
  if (Number(used) + adding > (guest ? MAX_BYTES.guest : MAX_BYTES.account)) throw new PageError(guest ? "Sign up to save more pages." : "Your Library is full.")
}

/** Saving over a page: only a long one is worth looking at the whole Library for. */
const LONG_BODY = 20_000

async function assertFolder(userId: string, folderId: string | null) {
  if (!folderId) return
  const [row] = await db
    .select({ id: folders.id })
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
  if (!row) throw new PageError("That folder doesn't exist anymore.")
}

export type Saved = "saved" | "gone" | "changed"

/**
 * The writer's first save. The id is made in the browser: if the reply got lost, trying again can't make a second page
 * (and can't write over what was changed on it meanwhile: see savePage).
 * If its folder was deleted meanwhile, the page goes to the top of the Library, so the words are never refused.
 */
export async function createWrittenPage(userId: string, folderId: string | null, input: { title: string; body: string }, id: string, known: string[]): Promise<Saved> {
  const [[folder]] = await Promise.all([
    folderId ? db.select({ id: folders.id }).from(folders).where(and(eq(folders.id, folderId), eq(folders.userId, userId))) : [],
    assertRoom(userId, Buffer.byteLength(input.body)),
  ])
  const [page] = await db
    .insert(pages)
    .values({ id, userId, folderId: folder?.id ?? null, ...input })
    .onConflictDoNothing({ target: pages.id })
    .returning({ id: pages.id })
  return page ? "saved" : savePage(userId, id, input, known)
}

/**
 * Saves what was written, unless the page was deleted ("gone") or changed somewhere else ("changed") since this device last saw it.
 * `known`: the versions this device has seen or sent.
 */
export async function savePage(userId: string, pageId: string, input: { title: string; body: string }, known: string[]): Promise<Saved> {
  return db.transaction(async (tx) => {
    const mine = and(eq(pages.id, pageId), eq(pages.userId, userId))
    const [now] = await tx.select({ title: pages.title, body: pages.body }).from(pages).where(mine).for("update")
    if (!now) return "gone"
    const version = versionOf(now)
    if (version === versionOf(input)) return "saved"
    if (!known.includes(version)) return "changed"
    if (input.body.length > LONG_BODY) await assertRoom(userId, Buffer.byteLength(input.body) - Buffer.byteLength(now.body), tx)
    await tx
      .update(pages)
      .set({ ...input, updatedAt: new Date() })
      .where(mine)
    return "saved"
  })
}

export async function createPage(userId: string, folderId: string | null, input: { title: string; body: string }) {
  await Promise.all([assertFolder(userId, folderId), assertRoom(userId, Buffer.byteLength(input.body))])
  const [page] = await db
    .insert(pages)
    .values({ userId, folderId, ...input })
    .returning({ id: pages.id })
  return page
}

export async function movePage(userId: string, pageId: string, folderId: string | null) {
  await assertFolder(userId, folderId)
  await db
    .update(pages)
    .set({ folderId })
    .where(and(eq(pages.id, pageId), eq(pages.userId, userId)))
}

export async function deletePage(userId: string, pageId: string) {
  await db.delete(pages).where(and(eq(pages.id, pageId), eq(pages.userId, userId)))
}

export async function createFolder(userId: string, parentId: string | null, name: string) {
  await assertFolder(userId, parentId)
  const [folder] = await db.insert(folders).values({ userId, parentId, name }).returning({ id: folders.id })
  return folder
}

export async function renameFolder(userId: string, folderId: string, name: string) {
  await db
    .update(folders)
    .set({ name })
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
}

/** The folder and every folder inside it, at any depth. (`union`, not `union all`: it ends even if two folders sit in each other.) */
async function folderAndInside(userId: string, folderId: string, on: Pick<typeof db, "execute"> = db) {
  const { rows } = await on.execute<{ id: string }>(sql`
    with recursive inside as (
      select id from folders where id = ${folderId} and user_id = ${userId}
      union
      select f.id from folders f join inside i on f.parent_id = i.id
    )
    select id from inside
  `)
  return rows.map((r) => r.id)
}

export async function moveFolder(userId: string, folderId: string, parentId: string | null) {
  await assertFolder(userId, parentId)
  await db.transaction(async (tx) => {
    // One move at a time per person: two at once could put each folder inside the other, and both would vanish.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`)
    // A folder can't go inside itself, or inside a folder that's inside it.
    if (parentId && (await folderAndInside(userId, folderId, tx)).includes(parentId)) {
      throw new PageError("A folder can't go inside itself.")
    }
    await tx
      .update(folders)
      .set({ parentId })
      .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
  })
}

/** Deletes the folder and everything inside it (the database cascades to inner folders and their pages). */
export async function deleteFolder(userId: string, folderId: string) {
  await db.delete(folders).where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
}

/** What deleting a folder would remove, for the "Delete?" question. */
export async function folderContents(userId: string, folderId: string) {
  const ids = await folderAndInside(userId, folderId)
  if (!ids.length) return { folders: 0, pages: 0 }
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(pages)
    .where(and(eq(pages.userId, userId), inArray(pages.folderId, ids)))
  return { folders: ids.length - 1, pages: n }
}

export type PageHit = { id: string; title: string; folderName: string | null }

/** Each partial word becomes a prefix match, so "photo syn" finds "Photosynthesis" while typing. */
function prefixQuery(q: string) {
  return q
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u) // \p{M}: the vowel signs in Hindi and other scripts
    .filter(Boolean)
    .map((w) => `${w}:*`)
    .join(" & ")
}

/** Words anywhere in the page (title first), plus typos in the title ("photosyntesis"). */
export async function searchPages(userId: string, q: string, limit = 12) {
  const raw = q.trim()
  if (!raw) return []
  const tsq = prefixQuery(raw)
  const { rows } = await db.execute<PageHit>(sql`
    with words as (
      select id, ts_rank_cd(search, query) as score
      from pages, to_tsquery('english', ${tsq}) as query
      where ${tsq} <> '' and user_id = ${userId} and search @@ query
    ),
    typo as (
      select id, word_similarity(${raw}, title) * 0.5 as score
      from pages
      where user_id = ${userId} and word_similarity(${raw}, title) > 0.35
    ),
    best as (
      select id, max(score) as score from (select * from words union all select * from typo) hits group by id
    )
    select p.id, p.title, f.name as "folderName"
    from best b join pages p on p.id = b.id left join folders f on f.id = p.folder_id
    order by b.score desc, p.updated_at desc
    limit ${limit}
  `)
  if (rows.length) return rows
  // Nothing by whole words: exactly as typed ("2.0", half a word).
  const typed = `%${raw.replace(/[\\%_]/g, "\\$&")}%`
  const asTyped = await db.execute<PageHit>(sql`
    select p.id, p.title, f.name as "folderName"
    from pages p left join folders f on f.id = p.folder_id
    where p.user_id = ${userId} and (p.title ilike ${typed} or p.body ilike ${typed})
    order by p.updated_at desc
    limit ${limit}
  `)
  return asTyped.rows
}
