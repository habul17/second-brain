import "server-only"
import { eq, isNotNull, notInArray, or, type Column } from "drizzle-orm"
import { db } from "@/db"
import { notes, sections, topics } from "@/db/schema"

/** Keeps out notes that are archived or sit in a paused section. Pass the note id column of the query (cards.noteId or notes.id). */
export function notInPausedSection(noteId: Column) {
  return notInArray(
    noteId,
    db
      .select({ id: notes.id })
      .from(notes)
      .innerJoin(topics, eq(topics.id, notes.topicId))
      .innerJoin(sections, eq(sections.id, topics.sectionId))
      .where(or(eq(sections.paused, true), isNotNull(notes.archivedAt))),
  )
}
