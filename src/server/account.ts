import "server-only"
import { and, count, eq } from "drizzle-orm"
import { db } from "@/db"
import { account, pageCards, pages } from "@/db/schema"

/** How many pages and cards an account holds: said out loud before it's deleted. */
export async function accountSize(userId: string) {
  const [[p], [c]] = await Promise.all([
    db.select({ n: count() }).from(pages).where(eq(pages.userId, userId)),
    db.select({ n: count() }).from(pageCards).where(eq(pageCards.userId, userId)),
  ])
  return { pages: p?.n ?? 0, cards: c?.n ?? 0 }
}

/** False for someone who signed up with Google or GitHub and never chose a password. */
export async function hasPassword(userId: string) {
  const [row] = await db.select({ id: account.id }).from(account).where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
  return Boolean(row)
}
