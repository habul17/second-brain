import { Fragment } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight } from "lucide-react"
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

const label = "mb-2 text-xs font-bold tracking-wider text-muted-foreground uppercase"

export default async function NotePage({ params }: PageProps<"/n/[noteId]">) {
  const { user, full } = await load((await params).noteId)
  const [sections, tree] = await Promise.all([listSections(user.id), sectionTree(user.id)])
  const { note, section, topic, patterns, problems, backlinks } = full
  const icons = sectionIcons(sections)
  // Section › Topic › Subtopic.
  const crumbs = [{ name: section.name }, ...(topic.parent ? [{ name: topic.parent.name }] : []), { name: topic.name }]

  // Review date, difficulty and patterns, shown after the step.
  const meta = (
    <div className="grid gap-1">
      {full.card?.due && (
        <p className="font-hand text-xl text-muted-foreground">
          {relativeDue(full.card.due) === "due now" ? "due for review now" : `next review ${relativeDue(full.card.due)}`}
        </p>
      )}
      {(note.difficulty || patterns.length > 0) && (
        <p className="flex flex-wrap gap-x-1.5 text-[0.92rem] text-muted-foreground">
          {note.difficulty && <span className="capitalize">{note.difficulty}</span>}
          {patterns.map((p, i) => (
            <Fragment key={p.id}>
              {(i > 0 || note.difficulty) && <span aria-hidden>·</span>}
              <Link href={`/n/${p.id}`} className="underline-offset-4 hover:text-foreground hover:underline">
                {p.title}
              </Link>
            </Fragment>
          ))}
        </p>
      )}
    </div>
  )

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
              {/* ☰ on a phone; on a laptop only while the sidebar is hidden. */}
              <div className="pt-1 lg:pt-2">
                <SidebarToggle />
              </div>
            </div>
          }
        >
          {/* Where the note lives, when it comes back, and what else to do with it: after the step, not before. */}
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4 border-t pt-6">
            <div className="grid min-w-0 gap-1.5">
              <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1 text-[0.9rem] text-muted-foreground">
                {crumbs.map((c, i) => (
                  <Fragment key={i}>
                    {i > 0 && <ChevronRight className="size-3.5 shrink-0" />}
                    <Link href={`/s/${section.id}`} className="truncate hover:text-foreground">
                      {c.name}
                    </Link>
                  </Fragment>
                ))}
              </nav>
              {meta}
            </div>
            <NoteMenu note={note} />
          </div>
          {(problems.length > 0 || backlinks.length > 0) && (
            <aside className="grid gap-6 pt-6 pb-10">
            {problems.length > 0 && (
              <div>
                <h2 className={label}>Problems that use this pattern</h2>
                <ul>
                  {problems.map((p) => (
                    <li key={p.id} className="border-b last:border-b-0">
                      <Link href={`/n/${p.id}`} className="flex items-center gap-3 py-2.5 hover:underline">
                        <span className="min-w-0 flex-1 truncate">{p.title}</span>
                        {p.difficulty && <span className="text-sm text-muted-foreground capitalize">{p.difficulty}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {backlinks.length > 0 && (
              <div>
                <h2 className={label}>Notes that link here</h2>
                <ul>
                  {backlinks.map((b) => (
                    <li key={b.id} className="border-b last:border-b-0">
                      <Link href={`/n/${b.id}`} className="block truncate py-2.5 hover:underline">
                        {b.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            </aside>
          )}
        </NoteView>
      </div>
    </NoteShell>
  )
}
