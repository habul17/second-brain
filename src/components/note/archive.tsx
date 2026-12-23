"use client"

import { useRouter } from "next/navigation"
import { Archive, ArchiveRestore, Ellipsis } from "lucide-react"
import { toast } from "sonner"
import { archiveNotesAction, unarchiveNotesAction } from "@/actions/library"
import { IconButton, QuietButton } from "@/components/kit"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

const FAILED = "That didn't work. Check your connection."

type Router = ReturnType<typeof useRouter>

/** Runs an archive, then shows a toast with Undo. Undo brings the notes back with their reviews as they were. */
export async function archiveWithUndo(run: () => Promise<string[]>, router: Router, what: string) {
  const ids = await run().catch(() => null)
  if (!ids) return void toast(FAILED)
  router.refresh()
  if (!ids.length) {
    toast("Nothing to archive here.")
    return
  }
  toast(`Archived ${what}`, {
    action: {
      label: "Undo",
      onClick: async () => {
        if (!(await unarchiveNotesAction(ids, false).then(() => true, () => false))) return void toast(FAILED)
        router.refresh()
      },
    },
  })
}

/** The note page: Archive, or Bring back while it is archived. */
export function ArchiveNoteButton({ noteId, archived }: { noteId: string; archived: boolean }) {
  const router = useRouter()
  if (archived) {
    return (
      <IconButton
        label="Bring back"
        title="Bring back (reviews start fresh)"
        onClick={async () => {
          if (!(await unarchiveNotesAction([noteId], true).then(() => true, () => false))) return void toast(FAILED)
          router.refresh()
          toast("Brought back. Its reviews start fresh, from tomorrow.")
        }}
      >
        <ArchiveRestore />
      </IconButton>
    )
  }
  return (
    <IconButton label="Archive" title="Archive" onClick={() => archiveWithUndo(() => archiveNotesAction([noteId]), router, "this note")}>
      <Archive />
    </IconButton>
  )
}

/** The small ⋯ menu on a note row in a list. */
export function NoteRowMenu({ noteId, title }: { noteId: string; title: string }) {
  const router = useRouter()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label={`${title} options`} edge="end" className="sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 sm:data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100">
          <Ellipsis />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => archiveWithUndo(() => archiveNotesAction([noteId]), router, `"${title}"`)}>
          <Archive /> Archive
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The Archive page: put one note back into the lists, with fresh reviews. */
export function BringBackButton({ noteId }: { noteId: string }) {
  const router = useRouter()
  return (
    <QuietButton
      className="shrink-0"
      onClick={async () => {
        if (!(await unarchiveNotesAction([noteId], true).then(() => true, () => false))) return void toast(FAILED)
        router.refresh()
        toast("Brought back. Its reviews start fresh, from tomorrow.")
      }}
    >
      <ArchiveRestore className="size-4" /> Bring back
    </QuietButton>
  )
}
