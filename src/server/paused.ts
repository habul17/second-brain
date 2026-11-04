import "server-only"
import { eq, notInArray, type Column } from "drizzle-orm"
import { db } from "@/db"
import { notes, sections, topics } from "@/db/schema"

/** Keeps out notes that sit in a paused section. Pass the note id column of the query (cards.noteId or notes.id). */
export function notInPausedSection(noteId: Column) {
  return notInArray(
    noteId,
    db
      .select({ id: notes.id })
      .from(notes)
      .innerJoin(topics, eq(topics.id, notes.topicId))
      .innerJoin(sections, eq(sections.id, topics.sectionId))
      .where(eq(sections.paused, true)),
  )
}
