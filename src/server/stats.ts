import "server-only"
import { and, asc, count, desc, eq, gt, gte, isNull, lte, sql } from "drizzle-orm"
import { db } from "@/db"
import { cards, notes, reviews, sections, studyBlocks, topics } from "@/db/schema"
import { notInPausedSection } from "@/server/paused"
import { topicPath } from "@/server/topic-path"

/** A weak spot: reviewed, and forgotten more than once or FSRS rates it hard to remember. */
export const isWeak = sql<boolean>`(${cards.reps} > 0 and (${cards.lapses} >= 2 or ${cards.difficulty} >= 7))`

/** YYYY-MM-DD for a moment, in the user's time zone. */
export function localDate(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date)
}

export function addDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Reviews per local day for the last `days` days, plus the current streak. */
export async function activity(userId: string, timeZone: string, days = 26 * 7) {
  const since = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000)
  const rows = await db
    .select({
      day: sql<string>`to_char(${reviews.reviewedAt} at time zone ${timeZone}, 'YYYY-MM-DD')`,
      n: count(),
    })
    .from(reviews)
    .where(and(eq(reviews.userId, userId), gt(reviews.reviewedAt, since)))
    .groupBy(sql`1`)
  const byDay = Object.fromEntries(rows.map((r) => [r.day, r.n])) as Record<string, number>

  const today = localDate(new Date(), timeZone)
  // Today still counts as "on streak" until midnight, even before you've reviewed.
  let cursor = byDay[today] ? today : addDays(today, -1)
  let streak = 0
  while (byDay[cursor]) {
    streak++
    cursor = addDays(cursor, -1)
  }

  const cells = Array.from({ length: days }, (_, i) => {
    const day = addDays(today, i - days + 1)
    return { day, n: byDay[day] ?? 0 }
  })
  return { cells, streak, today, reviewedToday: byDay[today] ?? 0 }
}

/** Due now, and what's coming tomorrow. Paused sections don't count. */
export async function dueSummary(userId: string) {
  const now = new Date()
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  const [[due], [soon]] = await Promise.all([
    db.select({ n: count() }).from(cards).where(and(eq(cards.userId, userId), lte(cards.due, now), notInPausedSection(cards.noteId))),
    db
      .select({ n: count() })
      .from(cards)
      .where(and(eq(cards.userId, userId), gt(cards.due, now), lte(cards.due, tomorrow), notInPausedSection(cards.noteId))),
  ])
  return { due: due.n, tomorrow: soon.n }
}

/**
 * Notes you keep forgetting: forgotten more than once, or FSRS rates them hard to remember. Paused sections are left out.
 * `reason` is a short human explanation for the list.
 */
export async function weakSpots(userId: string, limit = 20) {
  const rows = await db
    .select({
      id: notes.id,
      title: notes.title,
      kind: notes.kind,
      topicName: topicPath,
      sectionName: sections.name,
      lapses: cards.lapses,
      difficulty: cards.difficulty,
      reps: cards.reps,
      due: cards.due,
    })
    .from(cards)
    .innerJoin(notes, eq(notes.id, cards.noteId))
    .innerJoin(topics, eq(topics.id, notes.topicId))
    .innerJoin(sections, eq(sections.id, topics.sectionId))
    .where(and(eq(cards.userId, userId), isWeak, eq(sections.paused, false), isNull(notes.archivedAt)))
    .orderBy(desc(cards.lapses), desc(cards.difficulty))
    .limit(limit)
  return rows.map((r) => ({
    ...r,
    reason: r.lapses >= 2 ? `Forgot ${r.lapses} times` : "Hard to remember",
  }))
}

/** Today in the user's time zone: minutes spent reviewing, how many reviews, and the notes reviewed (newest first). */
export async function today(userId: string, timeZone: string) {
  const day = localDate(new Date(), timeZone)
  const onToday = sql`to_char(${reviews.reviewedAt} at time zone ${timeZone}, 'YYYY-MM-DD') = ${day}`
  const since = new Date(Date.now() - 36 * 60 * 60 * 1000)
  const rows = await db
    .select({ title: notes.title, ms: reviews.durationMs })
    .from(reviews)
    .innerJoin(notes, eq(notes.id, reviews.noteId))
    .where(and(eq(reviews.userId, userId), gt(reviews.reviewedAt, since), onToday))
    .orderBy(desc(reviews.reviewedAt))
  const blocks = await db
    .select({ subject: studyBlocks.subject, startedAt: studyBlocks.startedAt, endedAt: studyBlocks.endedAt })
    .from(studyBlocks)
    .where(and(eq(studyBlocks.userId, userId), gt(studyBlocks.startedAt, since), sql`to_char(${studyBlocks.startedAt} at time zone ${timeZone}, 'YYYY-MM-DD') = ${day}`))
    .orderBy(desc(studyBlocks.startedAt))
  const reviewMs = rows.reduce((sum, r) => sum + (r.ms ?? 0), 0)
  const studyMs = blocks.reduce((sum, b) => sum + (b.endedAt.getTime() - b.startedAt.getTime()), 0)
  return {
    minutes: Math.round((reviewMs + studyMs) / 60000),
    reviews: rows.length,
    blocks: blocks.length,
    titles: [...new Set([...blocks.map((b) => b.subject), ...rows.map((r) => r.title)])],
  }
}

/**
 * The notes due now, in the same order the review session takes them, with how the last review went.
 * `slipped`: forgot or shaky last time.
 */
export async function dueNotes(userId: string, limit: number) {
  const lastRating = sql<number | null>`(select ${reviews.rating} from ${reviews} where ${reviews.noteId} = ${cards.noteId} order by ${reviews.reviewedAt} desc limit 1)`
  const rows = await db
    .select({ id: notes.id, title: notes.title, sectionName: sections.name, lastRating })
    .from(cards)
    .innerJoin(notes, eq(notes.id, cards.noteId))
    .innerJoin(topics, eq(topics.id, notes.topicId))
    .innerJoin(sections, eq(sections.id, topics.sectionId))
    .where(and(eq(cards.userId, userId), lte(cards.due, new Date()), eq(sections.paused, false), isNull(notes.archivedAt)))
    .orderBy(asc(cards.due), asc(cards.noteId))
    .limit(limit)
  return rows.map(({ lastRating, ...r }) => ({ ...r, slipped: lastRating != null && lastRating < 3 }))
}

/** Share of reviews in the last 30 days that weren't "Forgot", 0–100. Null before any review. */
export async function rememberedPercent(userId: string) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const [row] = await db
    .select({ total: count(), kept: sql<number>`count(*) filter (where ${reviews.rating} > 1)::int` })
    .from(reviews)
    .where(and(eq(reviews.userId, userId), gte(reviews.reviewedAt, since)))
  return row.total ? Math.round((row.kept / row.total) * 100) : null
}

/** Reviews due on each of the next 7 local days (tomorrow first). Paused sections don't count. */
export async function comingUp(userId: string, timeZone: string) {
  const start = localDate(new Date(), timeZone)
  const end = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000)
  const rows = await db
    .select({ day: sql<string>`to_char(${cards.due} at time zone ${timeZone}, 'YYYY-MM-DD')`, n: count() })
    .from(cards)
    .where(and(eq(cards.userId, userId), gt(cards.due, new Date()), lte(cards.due, end), notInPausedSection(cards.noteId)))
    .groupBy(sql`1`)
  const byDay = Object.fromEntries(rows.map((r) => [r.day, r.n])) as Record<string, number>
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i + 1)
    return { day, n: byDay[day] ?? 0 }
  })
}
