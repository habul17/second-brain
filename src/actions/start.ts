"use server"

import { and, count, eq } from "drizzle-orm"
import { headers } from "next/headers"
import { z } from "zod"
import { db } from "@/db"
import { notes, pages, user as users } from "@/db/schema"
import { auth } from "@/lib/auth"
import { noteInput } from "@/lib/note-input"
import { START_NOTES, startNoteMarkdown } from "@/lib/start-notes"
import { addCard, answerCard } from "@/server/cards"
import { seedDemoPages } from "@/server/demo-pages"
import { createNote } from "@/server/notes"
import { isOwner } from "@/server/owner"
import { createPage } from "@/server/pages"
import { recordReview } from "@/server/review"
import { findSectionByName } from "@/server/sections"
import { requireUser } from "@/server/session"
import { findOrCreateTopic } from "@/server/topics"

const claim = z.object({
  pick: z.enum(["dsa", "web", "ai"]),
  rating: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  score: z.number().min(0).max(1).nullable(),
})

/**
 * The end of the first 2 minutes: the note they read becomes their first real note, with the rating they gave it.
 * Safe to call twice (a refresh): the second call finds the note and stops.
 */
export async function claimStartAction(raw: z.input<typeof claim>) {
  const user = await requireUser()
  const { pick, rating, score } = claim.parse(raw)
  const sample = START_NOTES[pick]

  // A guest who said "Not now" keeps their progress for 30 days; a demo account lasts a day (see the cron).
  if (user.isAnonymous && user.name !== "Guest") {
    await db.update(users).set({ name: "Guest" }).where(eq(users.id, user.id))
    // Rewrite the session cookie's saved copy, so pages see "Guest" now and not in 5 minutes.
    await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } })
  }

  // The simple app: the note they read becomes their first page, and its question their first card, answered once.
  if (!isOwner(user.id)) {
    const [page] = await db.select({ id: pages.id }).from(pages).where(and(eq(pages.userId, user.id), eq(pages.title, sample.title)))
    if (page) return
    const made = await createPage(user.id, null, { title: sample.title, body: startNoteMarkdown(sample) })
    const card = await addCard(user.id, made.id, { front: sample.question, back: sample.points.join("\n") })
    await answerCard(user.id, card.id, rating, null)
    return
  }

  const [have] = await db.select({ id: notes.id }).from(notes).where(and(eq(notes.userId, user.id), eq(notes.title, sample.title)))
  if (have) return
  const section = await findSectionByName(user.id, sample.section)
  if (!section) return
  const topic = await findOrCreateTopic(user.id, section.id, sample.topic)
  const note = await createNote(
    user.id,
    topic.id,
    noteInput.parse({ title: sample.title, gist: sample.lines.slice(0, 3).join("\n"), understand: startNoteMarkdown(sample), sayIt: sample.sayIt, keyPoints: sample.points }),
  )
  // No revalidatePath: it would re-render /start mid-flow. "Go to Home" refreshes.
  await recordReview(user.id, { noteId: note.id, rating, mode: "daily", prompt: sample.question, score, durationMs: 0, patternCorrect: null, testsPassed: null, testsTotal: null })
}

/** "Try the demo": fill a fresh demo account with sample pages and cards (once). */
export async function seedDemoAction() {
  const user = await requireUser()
  if (!user.isAnonymous) return
  // A demo account is never the owner, so it gets the simple app's samples.
  const [{ n }] = await db.select({ n: count() }).from(pages).where(eq(pages.userId, user.id))
  if (n === 0) await seedDemoPages(user.id)
}
