import { notFound } from "next/navigation"
import { z } from "zod"
import { NoteMenu } from "@/components/note/note-menu"
import { NoteShell, SidebarToggle } from "@/components/note/note-shell"
import { NoteView } from "@/components/note/note-view"
import { sectionIcons } from "@/lib/icons"
import { getNote } from "@/server/notes"
import { listSections } from "@/server/sections"
import { requireUser } from "@/server/session"
import { sectionTree } from "@/server/topics"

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

function relativeDue(due: Date | undefined) {
  if (!due) return "not scheduled"
  const days = Math.ceil((due.getTime() - Date.now()) / 86_400_000)
  if (days <= 0) return "due now"
  if (days === 1) return "tomorrow"
  if (days < 30) return `in ${days} days`
  const months = Math.round(days / 30)
  return `in ${months} month${months === 1 ? "" : "s"}`
}

export default async function NotePage({ params }: PageProps<"/n/[noteId]">) {
  const { user, full } = await load((await params).noteId)
  const [sections, tree] = await Promise.all([listSections(user.id), sectionTree(user.id)])
  const { note, section } = full
  const icons = sectionIcons(sections)

  return (
    <NoteShell sections={sections.map((s) => ({ id: s.id, name: s.name, icon: icons[s.id] }))} topics={tree} sectionId={section.id} noteId={note.id}>
      <div className="mx-auto grid w-full max-w-[760px] grid-cols-[minmax(0,1fr)] content-start px-4 pt-5 sm:px-8 sm:pt-[22px] lg:mx-0 lg:max-w-none lg:px-6 lg:pt-10">
        <NoteView
          full={full}
          nextReview={relativeDue(full.card?.due)}
          header={
            <div className="flex items-start gap-3">
              <h1 className="min-w-0 flex-1 text-[1.9rem] leading-[1.15] font-medium tracking-tight text-balance sm:text-[2.4rem] lg:text-[2.75rem] lg:font-semibold">
                {note.title}
              </h1>
              {/* Edit and Practice; ☰ on a phone, and on a laptop only while the sidebar is hidden. */}
              <div className="flex items-center gap-1.5 pt-1 lg:pt-2">
                <NoteMenu note={note} />
                <SidebarToggle />
              </div>
            </div>
          }
        />
      </div>
    </NoteShell>
  )
}
