import { notFound } from "next/navigation"
import { z } from "zod"
import { NoteView } from "@/components/note/note-view"
import { minutesLeft } from "@/lib/note-parts"
import { getNote, nextInTopic } from "@/server/notes"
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

/** Reading a note: one part at a time, in focus mode. `?part=2` opens at a part (Home's "Continue reading"). */
export default async function NotePage({ params, searchParams }: PageProps<"/n/[noteId]">) {
  const [{ noteId }, query] = await Promise.all([params, searchParams])
  const { user, full } = await load(noteId)
  const next = await nextInTopic(user.id, full.note.topicId, full.note.id)

  return (
    // data-full: the layout drops its padding; the reader sets its own.
    <div data-full>
      <NoteView
        key={full.note.id}
        full={full}
        startPart={Number(query.part) || 0}
        next={next && { id: next.id, title: next.title, minutes: minutesLeft(next) }}
      />
    </div>
  )
}
