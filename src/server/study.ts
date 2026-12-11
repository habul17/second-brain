import "server-only"
import { db } from "@/db"
import { studyBlocks } from "@/db/schema"

const MAX_MS = 4 * 60 * 60 * 1000

/** Saves one study block. Rejects blocks that end before they start, run over 4 hours, or end in the future. */
export async function logStudyBlock(userId: string, subject: string, startedAt: Date, endedAt: Date) {
  const ms = endedAt.getTime() - startedAt.getTime()
  if (!(ms > 0)) return { error: "endedAt must be after startedAt." }
  if (ms > MAX_MS) return { error: "A block can be at most 4 hours. Log longer sessions as several blocks." }
  if (endedAt.getTime() > Date.now() + 5 * 60 * 1000) return { error: "endedAt is in the future." }
  await db.insert(studyBlocks).values({ userId, subject: subject.trim(), startedAt, endedAt })
  return { logged: subject.trim(), minutes: Math.round(ms / 60000) }
}
