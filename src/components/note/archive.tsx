"use client"

import { useRouter } from "next/navigation"
import { Archive, ArchiveRestore, MoreHorizontal } from "lucide-react"
import { toast } from "sonner"
import { archiveNotesAction, unarchiveNotesAction } from "@/actions/library"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

type Router = ReturnType<typeof useRouter>

/** Runs an archive, then shows a toast with Undo. Undo brings the notes back with their reviews as they were. */
export async function archiveWithUndo(run: () => Promise<string[]>, router: Router, what: string) {
  const ids = await run()
  router.refresh()
  if (!ids.length) {
    toast("Nothing to archive here.")
    return
  }
  toast(`Archived ${what}`, {
    action: {
      label: "Undo",
      onClick: async () => {
        await unarchiveNotesAction(ids, false)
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
      <Button
        variant="outline"
        size="icon"
        aria-label="Bring back"
        title="Bring back (reviews start fresh)"
        onClick={async () => {
          await unarchiveNotesAction([noteId], true)
          router.refresh()
          toast("Brought back. Its reviews start fresh, from tomorrow.")
        }}
      >
        <ArchiveRestore />
      </Button>
    )
  }
  return (
    <Button variant="outline" size="icon" aria-label="Archive" title="Archive" onClick={() => archiveWithUndo(() => archiveNotesAction([noteId]), router, "this note")}>
      <Archive />
    </Button>
  )
}

/** The small ⋯ menu on a note row in a list. */
export function NoteRowMenu({ noteId, title }: { noteId: string; title: string }) {
  const router = useRouter()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`${title} options`} className="shrink-0 text-muted-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 sm:data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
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
    <Button
      variant="outline"
      size="sm"
      className="shrink-0"
      onClick={async () => {
        await unarchiveNotesAction([noteId], true)
        router.refresh()
        toast("Brought back. Its reviews start fresh, from tomorrow.")
      }}
    >
      <ArchiveRestore /> Bring back
    </Button>
  )
}
