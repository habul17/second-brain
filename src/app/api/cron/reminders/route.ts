import { timingSafeEqual } from "node:crypto"
import { and, eq, gt, lt, ne, notExists, or } from "drizzle-orm"
import { db } from "@/db"
import { session, user } from "@/db/schema"
import { sendDueReminders } from "@/server/push"

/** Called every 15 minutes by a scheduler (GitHub Actions) with the shared CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const given = Buffer.from(request.headers.get("authorization") ?? "")
  const expected = Buffer.from(`Bearer ${secret}`)
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response("Unauthorized", { status: 401 })
  }
  // Demo accounts last one day; guests from the first 2 minutes ("Not now", renamed "Guest") last until 30 days without opening the app.
  // Their notes, cards and sessions go with them (cascade).
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  // A session's date moves on (once a day) while the app is used.
  const recent = db
    .select({ id: session.id })
    .from(session)
    .where(and(eq(session.userId, user.id), gt(session.updatedAt, monthAgo)))
  const demos = await db
    .delete(user)
    .where(and(eq(user.isAnonymous, true), or(and(ne(user.name, "Guest"), lt(user.createdAt, dayAgo)), and(lt(user.createdAt, monthAgo), notExists(recent)))))
    .returning({ id: user.id })
  return Response.json({ ...(await sendDueReminders()), demosDeleted: demos.length })
}
