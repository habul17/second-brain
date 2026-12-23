import "server-only"
import { and, eq, inArray, ne, notExists } from "drizzle-orm"
import { db } from "@/db"
import { cards, folders, notes, pageCardReviews, pageCards, pages, pushSubscriptions, reviews, sections, settings, studyBlocks, topics, user } from "@/db/schema"
import { START_PAGE, startPageMarkdown } from "@/lib/start-notes"

/**
 * A guest (demo or first 2 minutes) signed in: their folders, pages, cards and card answers move into the real account,
 * before the guest is deleted (which would delete them too). Folders keep their nesting.
 */
export async function keepGuestPages(guestId: string, userId: string) {
  await db.transaction(async (tx) => {
    // The start's sample page, unchanged and without cards of their own: an account that already has it doesn't get a second one.
    const [have] = await tx.select({ id: pages.id }).from(pages).where(and(eq(pages.userId, userId), eq(pages.title, START_PAGE.title)))
    const ownCard = tx.select({ id: pageCards.id }).from(pageCards).where(and(eq(pageCards.pageId, pages.id), ne(pageCards.front, START_PAGE.question)))
    if (have) await tx.delete(pages).where(and(eq(pages.userId, guestId), eq(pages.title, START_PAGE.title), eq(pages.body, startPageMarkdown()), notExists(ownCard)))
    await tx.update(folders).set({ userId }).where(eq(folders.userId, guestId))
    await tx.update(pages).set({ userId }).where(eq(pages.userId, guestId))
    await tx.update(pageCards).set({ userId }).where(eq(pageCards.userId, guestId))
    await tx.update(pageCardReviews).set({ userId }).where(eq(pageCardReviews.userId, guestId))
  })
}

/**
 * A guest (from the first 2 minutes) signed in: their notes, reviews and settings move into the real account,
 * then the guest is deleted. All in one transaction, so if anything fails the guest keeps everything.
 *
 * Into an account that already has notes: same-named sections and topics are merged, and a guest note whose
 * title the account already has is dropped (the account's own note wins). Settings move only into an account made just now (`isNew`).
 */
export async function keepGuestNotes(guestId: string, userId: string, isNew: boolean) {
  await db.transaction(async (tx) => {
    // Sections: reuse one with the same name, else move the guest's own over (after the account's).
    const mine = await tx.select().from(sections).where(eq(sections.userId, userId))
    let last = Math.max(-1, ...mine.map((s) => s.position))
    const sectionMap = new Map<string, string>()
    for (const s of await tx.select().from(sections).where(eq(sections.userId, guestId))) {
      const same = mine.find((m) => m.name.toLowerCase() === s.name.toLowerCase())
      if (same) sectionMap.set(s.id, same.id)
      else {
        await tx.update(sections).set({ userId, position: ++last }).where(eq(sections.id, s.id))
        sectionMap.set(s.id, s.id)
      }
    }

    // Topics, parents before subtopics: reuse one with the same name in the same place, else move it.
    const mineTopics = await tx.select().from(topics).where(eq(topics.userId, userId))
    const topicMap = new Map<string, string>()
    const guestTopics = await tx.select().from(topics).where(eq(topics.userId, guestId))
    for (const t of [...guestTopics.filter((t) => !t.parentId), ...guestTopics.filter((t) => t.parentId)]) {
      const sectionId = sectionMap.get(t.sectionId)!
      const parentId = t.parentId ? (topicMap.get(t.parentId) ?? null) : null
      const same = mineTopics.find((m) => m.sectionId === sectionId && m.parentId === parentId && m.name.toLowerCase() === t.name.toLowerCase())
      if (same) topicMap.set(t.id, same.id)
      else {
        await tx.update(topics).set({ userId, sectionId, parentId }).where(eq(topics.id, t.id))
        topicMap.set(t.id, t.id)
      }
    }

    // Notes, with their review cards and history. Titles are unique per account, so a clash stays behind.
    const taken = new Set(
      (await tx.select({ title: notes.title }).from(notes).where(eq(notes.userId, userId))).map((n) => n.title.toLowerCase()),
    )
    const moving = (await tx.select({ id: notes.id, title: notes.title, topicId: notes.topicId }).from(notes).where(eq(notes.userId, guestId))).filter(
      (n) => !taken.has(n.title.toLowerCase()),
    )
    for (const n of moving) {
      await tx.update(notes).set({ userId, topicId: topicMap.get(n.topicId)! }).where(eq(notes.id, n.id))
    }
    const ids = moving.map((n) => n.id)
    if (ids.length) {
      await tx.update(cards).set({ userId }).where(inArray(cards.noteId, ids))
      await tx.update(reviews).set({ userId }).where(and(eq(reviews.userId, guestId), inArray(reviews.noteId, ids)))
    }

    await tx.update(studyBlocks).set({ userId }).where(eq(studyBlocks.userId, guestId))
    // Claude keys stay behind and go with the guest: someone else may have made them on a shared computer.
    await tx.update(pushSubscriptions).set({ userId }).where(eq(pushSubscriptions.userId, guestId))

    // A brand-new account takes the guest's choices (daily minutes, reminder time).
    if (isNew) {
      const [s] = await tx.select().from(settings).where(eq(settings.userId, guestId))
      if (s) {
        const { userId: _, ...choices } = s
        await tx.insert(settings).values({ ...choices, userId }).onConflictDoUpdate({ target: settings.userId, set: choices })
      }
    }

    // Everything left (empty starter sections, a clashing note) goes with the guest.
    await tx.delete(user).where(eq(user.id, guestId))
  })
}
