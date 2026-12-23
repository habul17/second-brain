import "server-only"
import { and, asc, count, eq, gt, gte, inArray, min, ne, sql } from "drizzle-orm"
import { db } from "@/db"
import { folders, pageCardLines, pageCardReviews, pageCards, pages, settings } from "@/db/schema"
import { cardKey, findCards, type FoundCard } from "@/lib/card-lines"
import { cardSchedule, newCard, type ReviewRating } from "@/server/fsrs"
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

/**
 * "Review all now" for a folder (and the folders inside it): every card not answered yet today, whatever its date.
 * Soonest due first. `left` counts all of them, for "Keep going".
 */
export async function folderCards(userId: string, folderId: string, timeZone: string, limit: number) {
  const all = await db.select({ id: folders.id, parentId: folders.parentId }).from(folders).where(eq(folders.userId, userId))
  if (!all.some((f) => f.id === folderId)) return { items: [] as DueCard[], left: 0 }
  const inside = (id: string): string[] => [id, ...all.filter((f) => f.parentId === id).flatMap((f) => inside(f.id))]
  const startOfToday = sql`(date_trunc('day', now() at time zone ${timeZone}) at time zone ${timeZone})`
  const where = and(
    eq(pageCards.userId, userId),
    inArray(pages.folderId, inside(folderId)),
    sql`(${pageCards.lastReview} is null or ${pageCards.lastReview} < ${startOfToday})`,
  )
  const [items, [left]] = await Promise.all([
    db
      .select({ ...card, pageId: pages.id, pageTitle: pages.title })
      .from(pageCards)
      .innerJoin(pages, eq(pages.id, pageCards.pageId))
      .where(where)
      .orderBy(asc(pageCards.due), asc(pageCards.createdAt))
      .limit(limit),
    db.select({ n: count() }).from(pageCards).innerJoin(pages, eq(pages.id, pageCards.pageId)).where(where),
  ])
  return { items, left: left.n }
}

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

/** A coming day in words: "tomorrow", "Friday", or "in 12 days". */
function dayName(date: Date, today: string, timeZone: string) {
  const days = Math.round((Date.parse(localDate(date, timeZone)) - Date.parse(today)) / 86_400_000)
  if (days <= 1) return "tomorrow"
  return days < 7 ? date.toLocaleDateString("en", { weekday: "long", timeZone }) : `in ${days} days`
}

/** What Home needs: is there a review today, and how big is it. */
export async function todayCards(userId: string, timeZone: string, dailyMinutes: number) {
  const day = localDate(new Date(), timeZone)
  const since = new Date(Date.now() - 36 * 60 * 60 * 1000)
  const [[due], [done], [any], [next]] = await Promise.all([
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
      .select({ due: min(pageCards.due) })
      .from(pageCards)
      .where(and(eq(pageCards.userId, userId), sql`${pageCards.due} >= ${endOfToday(timeZone)}`)),
  ])
  // Today's round is used up once you've answered a round's worth: the rest waits (or "Keep going").
  const perRound = cardsFor(dailyMinutes)
  const round = Math.min(due.n, Math.max(0, perRound - done.n))
  // "Keep going" promises one more round at most, never the whole pile.
  return {
    hasCards: any.n > 0,
    due: due.n,
    more: Math.min(due.n, perRound),
    reviewed: done.n,
    round,
    perRound,
    // Cards still waiting for their turn come first.
    next: due.n > round ? "tomorrow" : next.due ? dayName(next.due, day, timeZone) : null,
  }
}

/** A card's schedule, as it was before an answer, so Undo can put it back. */
export type CardSchedule = Pick<
  typeof pageCards.$inferSelect,
  "due" | "stability" | "difficulty" | "elapsedDays" | "scheduledDays" | "learningSteps" | "reps" | "lapses" | "state" | "lastReview"
>

export async function answerCard(userId: string, cardId: string, rating: ReviewRating, durationMs: number | null) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(pageCards)
      .where(and(eq(pageCards.id, cardId), eq(pageCards.userId, userId)))
      .for("update")
    if (!row) throw new PageError("This card was deleted.")
    const before: CardSchedule = {
      due: row.due,
      stability: row.stability,
      difficulty: row.difficulty,
      elapsedDays: row.elapsedDays,
      scheduledDays: row.scheduledDays,
      learningSteps: row.learningSteps,
      reps: row.reps,
      lapses: row.lapses,
      state: row.state,
      lastReview: row.lastReview,
    }
    const [zone] = await tx.select({ timezone: settings.timezone }).from(settings).where(eq(settings.userId, userId))
    await tx.update(pageCards).set(cardSchedule(row, rating, zone?.timezone ?? "UTC")).where(eq(pageCards.id, cardId))
    const [review] = await tx.insert(pageCardReviews).values({ userId, cardId, rating, durationMs }).returning({ id: pageCardReviews.id })
    return { reviewId: review.id, before }
  })
}

/**
 * Undo the last answer: the card gets its old schedule back and the answer is forgotten (streak and counts too).
 * Only the card's latest answer, and only soon after it.
 */
export async function undoAnswer(userId: string, reviewId: string, before: CardSchedule) {
  await db.transaction(async (tx) => {
    const [review] = await tx
      .select()
      .from(pageCardReviews)
      .where(and(eq(pageCardReviews.id, reviewId), eq(pageCardReviews.userId, userId)))
    if (!review?.cardId || Date.now() - review.reviewedAt.getTime() > 60 * 60 * 1000) throw new PageError("That answer can't be undone now.")
    const [newer] = await tx
      .select({ n: count() })
      .from(pageCardReviews)
      // Not the answer itself: the database keeps finer time than JavaScript, so it would look newer than its own copy.
      .where(and(eq(pageCardReviews.cardId, review.cardId), ne(pageCardReviews.id, reviewId), gt(pageCardReviews.reviewedAt, review.reviewedAt)))
    if (newer.n > 0) throw new PageError("That answer can't be undone now.")
    await tx.update(pageCards).set(before).where(and(eq(pageCards.id, review.cardId), eq(pageCards.userId, userId)))
    await tx.delete(pageCardReviews).where(eq(pageCardReviews.id, reviewId))
  })
}

/** For You: answers per local day (with the streak), today's minutes, and the share not forgotten in 30 days. */
export async function cardStats(userId: string, timeZone: string, days = 26 * 7) {
  const [rows, [kept]] = await Promise.all([
    db
      .select({
        day: sql<string>`to_char(${pageCardReviews.reviewedAt} at time zone ${timeZone}, 'YYYY-MM-DD')`,
        n: count(),
        ms: sql<number>`coalesce(sum(${pageCardReviews.durationMs}), 0)::int`,
      })
      .from(pageCardReviews)
      // Every day ever: a streak can be longer than the weeks shown.
      .where(eq(pageCardReviews.userId, userId))
      .groupBy(sql`1`),
    db
      .select({ total: count(), kept: sql<number>`count(*) filter (where ${pageCardReviews.rating} > 1)::int` })
      .from(pageCardReviews)
      .where(and(eq(pageCardReviews.userId, userId), gte(pageCardReviews.reviewedAt, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)))),
  ])
  const byDay = new Map(rows.map((r) => [r.day, r]))
  const today = localDate(new Date(), timeZone)
  const { streak, savers, lastSaved } = streakWithSavers(new Set(byDay.keys()), today)
  const cells = Array.from({ length: days }, (_, i) => {
    const day = addDays(today, i - days + 1)
    return { day, n: byDay.get(day)?.n ?? 0 }
  })
  return {
    cells,
    streak,
    savers,
    lastSaved,
    reviewedToday: byDay.has(today),
    today,
    // Any review today counts as at least a minute: "0 min" right after a review feels like nothing happened.
    minutesToday: byDay.has(today) ? Math.max(1, Math.round((byDay.get(today)?.ms ?? 0) / 60000)) : 0,
    // After a few answers it says nothing true: one "Forgot" on the first day would read "0% remembered".
    remembered: kept.total >= 20 ? Math.round((kept.kept / kept.total) * 100) : null,
  }
}

const SAVER_EVERY = 15
const MAX_SAVERS = 3

/**
 * Days in a row with at least one answer. Every 15 days in a row earns a saver (you hold at most 3);
 * a missed day uses one on its own, so the streak goes on (that day doesn't add to it). Today isn't missed until it's over.
 */
export function streakWithSavers(days: Set<string>, today: string) {
  let streak = 0
  let savers = 0
  let lastSaved: string | null = null
  const first = [...days].sort()[0]
  if (!first) return { streak, savers, lastSaved }
  for (let d = first; d <= today; d = addDays(d, 1)) {
    if (days.has(d)) {
      streak++
      if (streak % SAVER_EVERY === 0) savers = Math.min(MAX_SAVERS, savers + 1)
    } else if (d === today) {
      break
    } else if (streak > 0 && savers > 0) {
      savers--
      lastSaved = d
    } else {
      streak = 0
    }
  }
  return { streak, savers, lastSaved }
}

/** "84% remembered this week": only from your second week, with 50+ answers, and only when it's 70% or more. */
export async function weekRemembered(userId: string) {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const [[week], [first]] = await Promise.all([
    db
      .select({ total: count(), kept: sql<number>`count(*) filter (where ${pageCardReviews.rating} > 1)::int` })
      .from(pageCardReviews)
      .where(and(eq(pageCardReviews.userId, userId), gte(pageCardReviews.reviewedAt, weekAgo))),
    db.select({ at: sql<Date | null>`min(${pageCardReviews.reviewedAt})` }).from(pageCardReviews).where(eq(pageCardReviews.userId, userId)),
  ])
  if (!first.at || new Date(first.at) > weekAgo || week.total < 50) return null
  const pct = Math.round((week.kept / week.total) * 100)
  return pct >= 70 ? pct : null
}

/**
 * Reminders slow down when they're ignored, so nobody has to block them: daily for 3 days after your last answer,
 * then every 3rd day, then weekly after 2 weeks. One answer brings the daily reminder back.
 */
export async function remindToday(userId: string, timeZone: string, today: string) {
  const [answer] = await db.select({ at: sql<string | null>`max(${pageCardReviews.reviewedAt})` }).from(pageCardReviews).where(eq(pageCardReviews.userId, userId))
  // Never answered yet: count from the first card.
  const [made] = answer.at ? [answer] : await db.select({ at: sql<string | null>`min(${pageCards.createdAt})` }).from(pageCards).where(eq(pageCards.userId, userId))
  if (!made.at) return true
  const last = localDate(new Date(made.at), timeZone)
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${last}T12:00:00Z`)) / (24 * 60 * 60 * 1000))
  if (days <= 3) return true
  if (days < 14) return days % 3 === 0
  return days % 7 === 0
}
