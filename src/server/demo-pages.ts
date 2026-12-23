import "server-only"
import { and, eq, notExists, notInArray } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { db } from "@/db"
import { folders, pageCards, pages } from "@/db/schema"
import { addCard } from "@/server/cards"
import { createFolder, createPage } from "@/server/pages"

const SAMPLES = [
  {
    title: "How vaccines work",
    body: "A vaccine teaches your body to fight a germ before you meet it.\n\n- It shows your immune system a harmless piece of the germ.\n- Your body makes antibodies and memory cells.\n- If the real germ comes, your body fights it fast.\n\nExample: the flu shot is updated each year, because the flu virus changes.",
    cards: [
      { front: "What does a vaccine teach your body?", back: "To fight a germ before you meet it." },
      { front: "Why is the flu shot updated each year?", back: "The flu virus changes." },
    ],
  },
  {
    title: "Spaced repetition",
    body: "You remember more when you review just before you forget.\n\n- Each time you remember, the next review comes later.\n- Each time you forget, it comes back sooner.\n\nExample: tomorrow, then in 3 days, then in a week.",
    cards: [{ front: "When is the best time to review something?", back: "Just before you forget it." }],
  },
  {
    title: "Photosynthesis",
    body: "Plants make their own food from light.\n\n- They take in water and carbon dioxide.\n- Light gives the energy.\n- They make sugar and give off oxygen.",
    cards: [
      { front: "What do plants make in photosynthesis?", back: "Sugar (food), and they give off oxygen." },
      { front: "What gives the energy for photosynthesis?", back: "Light." },
    ],
  },
]

/** Signing in from the demo: its sample pages stay behind. One you changed (or made a card on) is yours, so it comes along. */
export async function dropDemoPages(userId: string) {
  for (const s of SAMPLES) {
    const ownCard = db
      .select({ id: pageCards.id })
      .from(pageCards)
      .where(and(eq(pageCards.pageId, pages.id), notInArray(pageCards.front, s.cards.map((c) => c.front))))
    await db.delete(pages).where(and(eq(pages.userId, userId), eq(pages.title, s.title), eq(pages.body, s.body), notExists(ownCard)))
  }
  // Their folder too, unless something is still in it.
  const inside = alias(folders, "inside")
  await db.delete(folders).where(
    and(
      eq(folders.userId, userId),
      eq(folders.name, "Sample"),
      notExists(db.select({ id: pages.id }).from(pages).where(eq(pages.folderId, folders.id))),
      notExists(db.select({ id: inside.id }).from(inside).where(eq(inside.parentId, folders.id))),
    ),
  )
}

/** "Try the demo" in the simple app: a folder of sample pages whose cards are due now, so the daily review shows at once. */
export async function seedDemoPages(userId: string) {
  const folder = await createFolder(userId, null, "Sample")
  for (const s of SAMPLES) {
    const page = await createPage(userId, folder.id, { title: s.title, body: s.body })
    for (const c of s.cards) {
      const card = await addCard(userId, page.id, c)
      await db
        .update(pageCards)
        .set({ due: new Date() })
        .where(and(eq(pageCards.id, card.id), eq(pageCards.userId, userId)))
    }
  }
}
