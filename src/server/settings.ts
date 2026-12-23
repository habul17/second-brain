import "server-only"
import { cache } from "react"
import { eq, sql } from "drizzle-orm"
import { db } from "@/db"
import { settings } from "@/db/schema"

export type Settings = typeof settings.$inferSelect

export async function getSettings(userId: string): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.userId, userId))
  if (row) return row
  const [created] = await db.insert(settings).values({ userId, dailyMinutes: 5 }).onConflictDoNothing().returning()
  return created ?? (await db.select().from(settings).where(eq(settings.userId, userId)))[0]
}

/**
 * Settings for rendering a page: read once per request, so the layout and the page share one database trip.
 * Actions keep using getSettings, so a change made in an action is never hidden by this copy.
 */
export const pageSettings = cache(getSettings)

export async function updateSettings(userId: string, patch: Partial<Omit<Settings, "userId">>) {
  await getSettings(userId)
  await db.update(settings).set(patch).where(eq(settings.userId, userId))
}

/** Known here and in the database. Each keeps its own list, and a zone missing from one would break every screen. */
export async function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz })
    await db.execute(sql`select now() at time zone ${tz}`)
    return true
  } catch {
    return false
  }
}
