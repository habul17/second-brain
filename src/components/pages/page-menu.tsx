"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Folder, Library } from "lucide-react"
import { toast } from "sonner"
import { deletePageAction, movePageAction } from "@/actions/pages"
import { forgetPage } from "@/lib/recent-pages"
import { useUserId } from "@/components/user-id"
import { MenuRow, QuietButton } from "@/components/kit"
import { PickSheet } from "@/components/pick-sheet"
import { ConfirmDelete } from "@/components/section-actions"
import type { LibraryFolder } from "@/server/pages"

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
  onKept,
  onDeleted,
}: {
  pageId: string
  title: string
  folderId: string | null
  folders: LibraryFolder[]
  cards: number
  /** Stops the page saving itself, so a save can't land after the delete. */
  beforeDelete: () => Promise<void>
  /** The delete didn't go through: the page saves itself again. */
  onKept: () => void
  onDeleted: () => void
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
    const res = await movePageAction(pageId, target).catch(() => null)
    if (!res?.ok) return void toast(res?.error ?? "Couldn't move it. Check your connection.")
    setHere(target)
    setMoving(false)
    toast(`Moved to ${target ? (folders.find((f) => f.id === target)?.name ?? "the folder") : "Library"}`)
  }

  const detail = cards ? `This also deletes ${cards === 1 ? "its card" : `its ${cards} cards`}. You can't undo this.` : "You can't undo this."

  return (
    <>
      <div className="flex gap-8">
        <QuietButton onClick={() => setMoving(true)}>Move</QuietButton>
        <QuietButton onClick={() => setDeleting(true)}>Delete</QuietButton>
      </div>

      <PickSheet open={moving} onOpenChange={setMoving} title="Move to" description={`Pick where ${title} goes`}>
        <div className="grid max-h-[60svh] grid-cols-[minmax(0,1fr)] overflow-y-auto">
          {[{ folder: null, depth: 0 }, ...tree(null, 1)].map(({ folder, depth }) => {
            const id = folder?.id ?? null
            return (
              <MenuRow key={id ?? "library"} icon={folder ? Folder : Library} disabled={id === here} onClick={() => moveTo(id)} style={{ paddingLeft: 16 + depth * 20 }}>
                <span className="min-w-0 flex-1 truncate">{folder?.name ?? "Library"}</span>
                {id === here && <Check className="size-4 shrink-0 text-muted-foreground" aria-label="It's here now" />}
              </MenuRow>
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
          try {
            await deletePageAction(pageId)
          } catch (e) {
            onKept()
            throw e
          }
          onDeleted()
          forgetPage(userId, pageId)
          router.replace("/library")
          router.refresh()
        }}
      />
    </>
  )
}
