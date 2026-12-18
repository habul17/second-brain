import { notFound } from "next/navigation"
import { z } from "zod"
import { NoteView } from "@/components/note/note-view"
import { getNote } from "@/server/notes"
import { requireUser } from "@/server/session"

async function load(noteId: string) {
  if (!z.uuid().safeParse(noteId).success) notFound()
  const user = await requireUser()
  const full = await getNote(user.id, noteId)
  if (!full) notFound()
  return { user, full }
}

export async function generateMetadata({ params }: PageProps<"/n/[noteId]">) {
  const { full } = await load((await params).noteId)
  return { title: full.note.title }
}

/** Reading a note: one screen, in focus mode. */
export default async function NotePage({ params }: PageProps<"/n/[noteId]">) {
  const { full } = await load((await params).noteId)
  return (
    // data-full: the layout drops its padding; the reader sets its own.
    <div data-full>
      <NoteView key={full.note.id} full={full} />
    </div>
  )
}
