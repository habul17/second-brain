import "server-only"
import { and, asc, count, eq, gt, gte, inArray, sql } from "drizzle-orm"
import { db } from "@/db"
import { pageCardLines, pageCardReviews, pageCards, pages } from "@/db/schema"
import { cardKey, findCards, type FoundCard } from "@/lib/card-lines"
import { newCard, schedule, type ReviewRating } from "@/server/fsrs"
import { PageError } from "@/server/pages"
import { addDays, localDate } from "@/server/stats"

export type PageCard = { id: string; front: string; back: string }
export type DueCard = PageCard & { pageId: string; pageTitle: string }

const SECONDS_PER_CARD = 15

/** A day's review fits the "Daily review" minutes in Settings (5 min = 20 cards). More only if you ask ("Keep going"). */
export const cardsFor = (minutes: number) => Math.max(1, Math.round((minutes * 60) / SECONDS_PER_CARD))
export const minutesFor = (cards: number) => Math.max(1, Math.round((cards * SECONDS_PER_CARD) / 60))

const card = { id: pageCards.id, front: pageCards.front, back: pageCards.back }

export async function listCards(userId: string, pageId: string): Promise<PageCard[]> {
  return db
    .select(card)
    .from(pageCards)
    .where(and(eq(pageCards.pageId, pageId), eq(pageCards.userId, userId)))
    .orderBy(asc(pageCards.createdAt))
}

export async function cardCount(userId: string, pageId: string) {
  const [row] = await db.select({ n: count() }).from(pageCards).where(and(eq(pageCards.pageId, pageId), eq(pageCards.userId, userId)))
  return row.n
}

/** A new card first comes back tomorrow: today you just wrote it. */
export async function addCard(userId: string, pageId: string, input: { front: string; back: string }) {
  const [page] = await db.select({ id: pages.id }).from(pages).where(and(eq(pages.id, pageId), eq(pages.userId, userId)))
  if (!page) throw new PageError("This page was deleted.")
  const [row] = await db
    .insert(pageCards)
    .values({ userId, pageId, ...input, ...newCard() })
    .returning(card)
  return row
}

export async function updateCard(userId: string, cardId: string, input: { front: string; back: string }) {
  const [row] = await db
    .update(pageCards)
    .set(input)
    .where(and(eq(pageCards.id, cardId), eq(pageCards.userId, userId)))
    .returning(card)
  if (!row) throw new PageError("This card was deleted.")
  return row
}

/** Everything about a card, so Undo can bring it back as it was. */
export type CardSnapshot = Omit<typeof pageCards.$inferSelect, "userId">

/** Returns the card as it was, schedule and all, for Undo. */
export async function deleteCard(userId: string, cardId: string): Promise<CardSnapshot | null> {
  const [row] = await db
    .delete(pageCards)
    .where(and(eq(pageCards.id, cardId), eq(pageCards.userId, userId)))
    .returning()
  if (!row) return null
  const { userId: _, ...snapshot } = row
  return snapshot
}

/** Undo a delete: the same card, with the same schedule, so its next review date doesn't reset. */
export async function restoreCard(userId: string, snapshot: CardSnapshot) {
  const [page] = await db.select({ id: pages.id }).from(pages).where(and(eq(pages.id, snapshot.pageId), eq(pages.userId, userId)))
  if (!page) throw new PageError("This page was deleted.")
  const [row] = await db
    .insert(pageCards)
    .values({ ...snapshot, userId })
    .onConflictDoNothing()
    .returning(card)
  if (!row) throw new PageError("Couldn't bring the card back.")
  return row
}

/** How many found cards the picker shows at once. */
const PICK_AT_ONCE = 20

/** Cards the page's own lines could make: not offered before (picked or skipped) and not already a card. */
export async function foundCards(userId: string, pageId: string): Promise<FoundCard[]> {
  const [page] = await db.select({ body: pages.body }).from(pages).where(and(eq(pages.id, pageId), eq(pages.userId, userId)))
  if (!page) return []
  const [offered, existing] = await Promise.all([
    db.select({ key: pageCardLines.key }).from(pageCardLines).where(eq(pageCardLines.pageId, pageId)),
    db.select({ front: pageCards.front }).from(pageCards).where(and(eq(pageCards.pageId, pageId), eq(pageCards.userId, userId))),
  ])
  const done = new Set([...offered.map((r) => r.key), ...existing.map((c) => cardKey(c.front))])
  return findCards(page.body)
    .filter((c) => !done.has(c.key))
    .slice(0, PICK_AT_ONCE)
}

/**
 * Adds the picked cards. Every card that was shown is remembered, so skipped lines aren't offered again.
 * The page is read again here: only cards its lines really make can be added.
 */
export async function makeCards(userId: string, pageId: string, input: { shown: string[]; picked: string[] }) {
  const shown = new Set(input.shown)
  const picked = new Set(input.picked)
  const offered = (await foundCards(userId, pageId)).filter((c) => shown.has(c.key))
  // The page changed since the list was shown (another tab): nothing to add, here's the new list.
  if (!offered.length) return { made: [], keys: [], found: await foundCards(userId, pageId) }
  const now = Date.now()
  const made = await db.transaction(async (tx) => {
    await tx
      .insert(pageCardLines)
      .values(offered.map((c) => ({ pageId, key: c.key })))
      .onConflictDoNothing()
    const rows = offered.filter((c) => picked.has(c.key))
    if (!rows.length) return []
    // One after another, so they keep the page's order.
    return tx
      .insert(pageCards)
      .values(rows.map((c, i) => ({ userId, pageId, front: c.front, back: c.back, ...newCard(), createdAt: new Date(now + i) })))
      .returning(card)
  })
  return { made, keys: offered.map((c) => c.key), found: await foundCards(userId, pageId) }
}

/** Undo "Add N cards": the cards go, and their lines can be offered again. */
export async function unmakeCards(userId: string, pageId: string, input: { cardIds: string[]; keys: string[] }) {
  const [page] = await db.select({ id: pages.id }).from(pages).where(and(eq(pages.id, pageId), eq(pages.userId, userId)))
  if (!page) throw new PageError("This page was deleted.")
  await db.transaction(async (tx) => {
    if (input.cardIds.length)
      await tx.delete(pageCards).where(and(eq(pageCards.userId, userId), eq(pageCards.pageId, pageId), inArray(pageCards.id, input.cardIds)))
    if (input.keys.length) await tx.delete(pageCardLines).where(and(eq(pageCardLines.pageId, pageId), inArray(pageCardLines.key, input.keys)))
  })
  return foundCards(userId, pageId)
}

/** The end of today in the user's time zone: a card due any time today can be reviewed this morning. */
const endOfToday = (timeZone: string) => sql`((date_trunc('day', now() at time zone ${timeZone}) + interval '1 day') at time zone ${timeZone})`

const dueToday = (userId: string, timeZone: string) => and(eq(pageCards.userId, userId), sql`${pageCards.due} < ${endOfToday(timeZone)}`)

/** Cards you've reviewed before come first (oldest due first), then new ones in the order you made them. */
export async function dueCards(userId: string, timeZone: string, limit: number): Promise<DueCard[]> {
  return db
    .select({ ...card, pageId: pages.id, pageTitle: pages.title })
    .from(pageCards)
    .innerJoin(pages, eq(pages.id, pageCards.pageId))
    .where(dueToday(userId, timeZone))
    .orderBy(sql`${pageCards.state} = 0`, asc(pageCards.due), asc(pageCards.createdAt))
    .limit(limit)
}

/** What Home needs: is there a review today, and how big is it. */
export async function todayCards(userId: string, timeZone: string, dailyMinutes: number) {
  const day = localDate(new Date(), timeZone)
  const since = new Date(Date.now() - 36 * 60 * 60 * 1000)
  const [[due], [done], [any], [tomorrow]] = await Promise.all([
    db.select({ n: count() }).from(pageCards).where(dueToday(userId, timeZone)),
    db
      .select({ n: count() })
      .from(pageCardReviews)
      .where(
        and(
          eq(pageCardReviews.userId, userId),
          gt(pageCardReviews.reviewedAt, since),
          sql`to_char(${pageCardReviews.reviewedAt} at time zone ${timeZone}, 'YYYY-MM-DD') = ${day}`,
        ),
      ),
    db.select({ n: count() }).from(pageCards).where(eq(pageCards.userId, userId)),
    db
      .select({ n: count() })
      .from(pageCards)
      .where(and(eq(pageCards.userId, userId), sql`${pageCards.due} >= ${endOfToday(timeZone)}`, sql`${pageCards.due} < ${endOfToday(timeZone)} + interval '1 day'`)),
  ])
  // Today's round is used up once you've answered a round's worth: the rest waits (or "Keep going").
  const perRound = cardsFor(dailyMinutes)
  const round = Math.min(due.n, Math.max(0, perRound - done.n))
  // "Keep going" promises one more round at most, never the whole pile.
  return { hasCards: any.n > 0, due: due.n, more: Math.min(due.n, perRound), reviewed: done.n, round, perRound, tomorrow: tomorrow.n }
}

export async function answerCard(userId: string, cardId: string, rating: ReviewRating, durationMs: number | null) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(pageCards)
      .where(and(eq(pageCards.id, cardId), eq(pageCards.userId, userId)))
      .for("update")
    if (!row) throw new PageError("This card was deleted.")
    await tx.update(pageCards).set(schedule(row, rating)).where(eq(pageCards.id, cardId))
    await tx.insert(pageCardReviews).values({ userId, cardId, rating, durationMs })
  })
}

/** For You: answers per local day (with the streak), today's minutes, and the share not forgotten in 30 days. */
export async function cardStats(userId: string, timeZone: string, days = 26 * 7) {
  const since = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000)
  const [rows, [kept]] = await Promise.all([
    db
      .select({
        day: sql<string>`to_char(${pageCardReviews.reviewedAt} at time zone ${timeZone}, 'YYYY-MM-DD')`,
        n: count(),
        ms: sql<number>`coalesce(sum(${pageCardReviews.durationMs}), 0)::int`,
      })
      .from(pageCardReviews)
      .where(and(eq(pageCardReviews.userId, userId), gt(pageCardReviews.reviewedAt, since)))
      .groupBy(sql`1`),
    db
      .select({ total: count(), kept: sql<number>`count(*) filter (where ${pageCardReviews.rating} > 1)::int` })
      .from(pageCardReviews)
      .where(and(eq(pageCardReviews.userId, userId), gte(pageCardReviews.reviewedAt, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)))),
  ])
  const byDay = new Map(rows.map((r) => [r.day, r]))
  const today = localDate(new Date(), timeZone)
  let cursor = byDay.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (byDay.has(cursor)) {
    streak++
    cursor = addDays(cursor, -1)
  }
  const cells = Array.from({ length: days }, (_, i) => {
    const day = addDays(today, i - days + 1)
    return { day, n: byDay.get(day)?.n ?? 0 }
  })
  return {
    cells,
    streak,
    today,
    // Any review today counts as at least a minute: "0 min" right after a review feels like nothing happened.
    minutesToday: byDay.has(today) ? Math.max(1, Math.round((byDay.get(today)?.ms ?? 0) / 60000)) : 0,
    remembered: kept.total ? Math.round((kept.kept / kept.total) * 100) : null,
  }
}
