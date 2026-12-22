import Link from "next/link"
import { redirect } from "next/navigation"
import { WithInfo } from "@/components/info"
import { PageTitle } from "@/components/kit"
import { BringBackButton } from "@/components/note/archive"
import { listArchived } from "@/server/notes"
import { isOwner } from "@/server/owner"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"

export const metadata = { title: "Archive" }

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** Archived notes: open one to read it, or bring it back into the lists and reviews. */
export default async function ArchivePage() {
  const user = await requireUser()
  // Archive is part of the full app only.
  if (!isOwner(user.id)) redirect("/library")
  const [notes, settings] = await Promise.all([listArchived(user.id), pageSettings(user.id)])
  const day = (d: Date) => d.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: settings.timezone })

  return (
    <div className="mx-auto grid w-full max-w-read grid-cols-[minmax(0,1fr)] gap-9">
      <div className="grid gap-3">
        <WithInfo
          about="Archive"
          info={
            <>
              <p>To archive a note, tap ⋯ on it. It stays out of your lists and reviews.</p>
              <p>Bringing it back starts its reviews fresh.</p>
            </>
          }
        >
          <PageTitle>Archive</PageTitle>
        </WithInfo>
        <p className="text-muted-foreground">{notes.length ? plural(notes.length, "note") : "Nothing archived."}</p>
      </div>

      {notes.length > 0 && (
        <ul className="grid divide-y border-y">
          {notes.map((n) => (
            <li key={n.id} className="flex items-center gap-3">
              <Link href={`/n/${n.id}`} className="grid min-h-14 min-w-0 flex-1 content-center gap-0.5 py-2">
                <span className="truncate">{n.title}</span>
                <span className="truncate text-sm text-muted-foreground">
                  {n.sectionName} › {n.topicName}
                  {n.archivedAt && ` · archived ${day(n.archivedAt)}`}
                </span>
              </Link>
              <BringBackButton noteId={n.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
