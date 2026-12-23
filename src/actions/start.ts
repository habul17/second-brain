"use server"

import { and, count, eq } from "drizzle-orm"
import { headers } from "next/headers"
import { z } from "zod"
import { db } from "@/db"
import { pages, user as users } from "@/db/schema"
import { auth } from "@/lib/auth"
import { START_PAGE, startPageMarkdown } from "@/lib/start-notes"
import { addCard, answerCard } from "@/server/cards"
import { seedDemoPages } from "@/server/demo-pages"
import { isOwner } from "@/server/owner"
import { createPage } from "@/server/pages"
import { requireUser } from "@/server/session"

// Older saves (from before the start had one sample) also carry pick and score: they're ignored.
const claim = z.object({ rating: z.union([z.literal(1), z.literal(2), z.literal(3)]) })

/**
 * The end of the first 2 minutes: the page they read becomes their first page, and its card is answered once with their rating.
 * Safe to call twice (a refresh): the second call finds the page and stops.
 */
export async function claimStartAction(raw: z.input<typeof claim>) {
  const user = await requireUser()
  const { rating } = claim.parse(raw)

  // A guest who said "Not now" keeps their progress until 30 days without opening the app; a demo account lasts a day (see the cron).
  if (user.isAnonymous && user.name !== "Guest") {
    await db.update(users).set({ name: "Guest" }).where(eq(users.id, user.id))
    // Rewrite the session cookie's saved copy, so pages see "Guest" now and not in 5 minutes.
    await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } })
  }

  // The owner signing in through the start keeps their app as it is: no sample page.
  if (isOwner(user.id)) return
  const [have] = await db.select({ id: pages.id }).from(pages).where(and(eq(pages.userId, user.id), eq(pages.title, START_PAGE.title)))
  if (have) return
  // No revalidatePath: it would re-render /start mid-flow. "Go to Home" refreshes.
  const page = await createPage(user.id, null, { title: START_PAGE.title, body: startPageMarkdown() })
  const card = await addCard(user.id, page.id, { front: START_PAGE.question, back: START_PAGE.answer })
  await answerCard(user.id, card.id, rating, null)
}

/** "Try the demo": fill a fresh demo account with sample pages and cards (once). */
export async function seedDemoAction() {
  const user = await requireUser()
  if (!user.isAnonymous) return
  // A demo account is never the owner, so it gets the simple app's samples.
  const [{ n }] = await db.select({ n: count() }).from(pages).where(eq(pages.userId, user.id))
  if (n === 0) await seedDemoPages(user.id)
}
