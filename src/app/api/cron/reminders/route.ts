import { timingSafeEqual } from "node:crypto"
import { and, eq, lt } from "drizzle-orm"
import { db } from "@/db"
import { user } from "@/db/schema"
import { sendDueReminders } from "@/server/push"

/** Called every 15 minutes by a scheduler (GitHub Actions) with the shared CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const given = Buffer.from(request.headers.get("authorization") ?? "")
  const expected = Buffer.from(`Bearer ${secret}`)
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response("Unauthorized", { status: 401 })
  }
  // Demo accounts last one day; their notes, cards and sessions go with them (cascade).
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const demos = await db.delete(user).where(and(eq(user.isAnonymous, true), lt(user.createdAt, dayAgo))).returning({ id: user.id })
  return Response.json({ ...(await sendDueReminders()), demosDeleted: demos.length })
}
