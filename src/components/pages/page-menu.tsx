"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Folder, Library } from "lucide-react"
import { toast } from "sonner"
import { deletePageAction, movePageAction } from "@/actions/pages"
import { forgetPage } from "@/lib/recent-pages"
import { useUserId } from "@/components/user-id"
import { PickSheet } from "@/components/pick-sheet"
import { ConfirmDelete } from "@/components/section-actions"
import type { LibraryFolder } from "@/server/pages"

const quiet = "inline-flex h-11 w-fit items-center text-muted-foreground transition-colors hover:text-foreground"
const menuRow = "mx-1.5 flex items-center gap-3 rounded-lg p-3.5 text-left transition-colors hover:bg-accent disabled:opacity-50"

const byName = (a: LibraryFolder, b: LibraryFolder) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })

/**
 * Move and Delete for one page: two quiet words under the writer (edit mode only, so reading stays clean).
 * The same things the Library's hold menu does, where people can find them.
 */
export function PageMenu({
  pageId,
  title,
  folderId,
  folders,
  cards,
  beforeDelete,
}: {
  pageId: string
  title: string
  folderId: string | null
  folders: LibraryFolder[]
  cards: number
  /** Stops the page saving itself, so a save can't land after the delete. */
  beforeDelete: () => Promise<void>
}) {
  const router = useRouter()
  const userId = useUserId()
  const [here, setHere] = useState(folderId)
  const [moving, setMoving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Folders as a tree: each one right under its parent, indented one step.
  const tree = (parent: string | null, depth: number): { folder: LibraryFolder; depth: number }[] =>
    folders
      .filter((f) => f.parentId === parent)
      .sort(byName)
      .flatMap((f) => [{ folder: f, depth }, ...tree(f.id, depth + 1)])

  async function moveTo(target: string | null) {
    const res = await movePageAction(pageId, target)
    if (!res.ok) return void toast(res.error)
    setHere(target)
    setMoving(false)
    toast(`Moved to ${target ? (folders.find((f) => f.id === target)?.name ?? "the folder") : "Library"}`)
  }

  const detail = cards ? `This also deletes ${cards === 1 ? "its card" : `its ${cards} cards`}. You can't undo this.` : "You can't undo this."

  return (
    <>
      <div className="flex gap-8">
        <button type="button" onClick={() => setMoving(true)} className={quiet}>
          Move
        </button>
        <button type="button" onClick={() => setDeleting(true)} className={quiet}>
          Delete
        </button>
      </div>

      <PickSheet open={moving} onOpenChange={setMoving} title="Move to" description={`Pick where ${title} goes`}>
        <div className="grid max-h-[60svh] overflow-y-auto">
          {[{ folder: null, depth: 0 }, ...tree(null, 1)].map(({ folder, depth }) => {
            const id = folder?.id ?? null
            const Icon = folder ? Folder : Library
            return (
              <button key={id ?? "library"} type="button" disabled={id === here} onClick={() => moveTo(id)} className={menuRow} style={{ paddingLeft: 14 + depth * 20 }}>
                <Icon className="size-[18px] shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{folder?.name ?? "Library"}</span>
                {id === here && <Check className="size-4 shrink-0 text-muted-foreground" aria-label="It's here now" />}
              </button>
            )
          })}
        </div>
      </PickSheet>

      <ConfirmDelete
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete "${title}"?`}
        description={detail}
        onConfirm={async () => {
          await beforeDelete()
          await deletePageAction(pageId)
          forgetPage(userId, pageId)
          router.replace("/library")
          router.refresh()
        }}
      />
    </>
  )
}
