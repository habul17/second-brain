"use client"

import { useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, ChevronDown, ChevronRight, FilePlus, FileText, Folder, FolderInput, FolderPlus, Layers, Library, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { createFolderAction, deleteFolderAction, deletePageAction, moveFolderAction, movePageAction, renameFolderAction } from "@/actions/pages"
import { NameDialog } from "@/components/name-dialog"
import { PickSheet } from "@/components/pick-sheet"
import { Press } from "@/components/press"
import { Outline } from "@/components/scribbles"
import { ConfirmDelete } from "@/components/section-actions"
import type { LibraryFolder, LibraryPage } from "@/server/pages"

// Which folders are open, kept in this browser so the Library looks the same next visit.
const KEY = "sb:open-folders"
const listeners = new Set<() => void>()

function readOpen() {
  try {
    return localStorage.getItem(KEY) ?? ""
  } catch {
    return ""
  }
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  window.addEventListener("storage", fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener("storage", fn)
  }
}

export function setOpen(id: string, open: boolean) {
  const ids = new Set(readOpen().split(",").filter(Boolean))
  if (open) ids.add(id)
  else ids.delete(id)
  try {
    localStorage.setItem(KEY, [...ids].join(","))
  } catch {}
  listeners.forEach((fn) => fn())
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`
/** "a", "a and b", "a, b and c". */
const list = (parts: string[]) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`)

/**
 * Hold (press and keep pressing) opens the menu: a finger on a phone, the mouse on a laptop.
 * A right-click opens it too. The tap that ends a hold doesn't also open the row.
 */
function useHold(onHold: () => void) {
  const timer = useRef<number | null>(null)
  const start = useRef({ x: 0, y: 0 })
  const held = useRef(false)
  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
  }
  const fire = () => {
    stop()
    held.current = true
    navigator.vibrate?.(10)
    onHold()
  }
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return
      held.current = false
      start.current = { x: e.clientX, y: e.clientY }
      stop()
      timer.current = window.setTimeout(fire, 450)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) stop()
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault()
      if (!held.current) fire()
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (!held.current) return
      e.preventDefault()
      e.stopPropagation()
      held.current = false
    },
  }
}

type Menu = { kind: "folder"; folder: LibraryFolder } | { kind: "page"; page: LibraryPage }
type Naming = { mode: "new"; parentId: string | null } | { mode: "rename"; folder: LibraryFolder }
type Moving = { kind: "folder" | "page"; id: string; name: string; from: string | null }
type Deleting = { kind: "folder" | "page"; id: string; name: string; detail: string }

const row =
  "flex min-h-12 w-full items-center gap-2.5 rounded-[10px] pr-3 text-left transition-colors select-none hover:bg-accent [-webkit-touch-callout:none]"
const indent = (depth: number) => ({ paddingLeft: 10 + depth * 22 })
const menuRow = "mx-1.5 flex items-center gap-3 rounded-lg p-3.5 text-left transition-colors hover:bg-accent disabled:opacity-50"

/** The Library: folders first, then pages, A–Z. A folder opens right here (▸/▾). Hold a folder or page for its menu. */
export function LibraryTree({ folders, pages }: { folders: LibraryFolder[]; pages: LibraryPage[] }) {
  const router = useRouter()
  const stored = useSyncExternalStore(subscribe, readOpen, () => "")
  const open = new Set(stored.split(",").filter(Boolean))
  const [menu, setMenu] = useState<Menu | null>(null)
  const [naming, setNaming] = useState<Naming | null>(null)
  const [moving, setMoving] = useState<Moving | null>(null)
  const [deleting, setDeleting] = useState<Deleting | null>(null)

  const foldersIn = (parentId: string | null) => folders.filter((f) => f.parentId === parentId).sort((a, b) => byName(a.name, b.name))
  const pagesIn = (folderId: string | null) => pages.filter((p) => p.folderId === folderId).sort((a, b) => byName(a.title, b.title))
  /** A folder and every folder inside it. */
  const inside = (id: string): string[] => [id, ...foldersIn(id).flatMap((f) => inside(f.id))]
  const empty = folders.length === 0 && pages.length === 0
  const folderCardCount = (id: string) => {
    const ids = new Set(inside(id))
    return pages.reduce((n, p) => n + (p.folderId && ids.has(p.folderId) ? p.cards : 0), 0)
  }

  function rows(parentId: string | null, depth: number): React.ReactNode[] {
    return [
      ...foldersIn(parentId).map((f) => {
        const isOpen = open.has(f.id)
        const hasAny = folders.some((x) => x.parentId === f.id) || pages.some((p) => p.folderId === f.id)
        return (
          <li key={f.id} role="treeitem" aria-expanded={isOpen} aria-selected={false}>
            <FolderRow folder={f} depth={depth} isOpen={isOpen} onHold={() => setMenu({ kind: "folder", folder: f })} />
            {isOpen && (
              <ul role="group">
                {hasAny ? (
                  rows(f.id, depth + 1)
                ) : (
                  <li className="flex min-h-12 items-center text-muted-foreground" style={indent(depth + 1)}>
                    <span className="w-4 shrink-0" />
                    <span className="pl-2.5">Hold the folder to add a page.</span>
                  </li>
                )}
              </ul>
            )}
          </li>
        )
      }),
      ...pagesIn(parentId).map((p) => (
        <li key={p.id} role="treeitem" aria-selected={false}>
          <PageRow page={p} depth={depth} onHold={() => setMenu({ kind: "page", page: p })} />
        </li>
      )),
    ]
  }

  function askDelete(m: Menu) {
    if (m.kind === "page") {
      const cards = m.page.cards
      const detail = cards ? `This also deletes ${cards === 1 ? "its card" : `its ${cards} cards`}. You can't undo this.` : "You can't undo this."
      setDeleting({ kind: "page", id: m.page.id, name: m.page.title, detail })
      return
    }
    const ids = inside(m.folder.id)
    const innerFolders = ids.length - 1
    const innerPageList = pages.filter((p) => p.folderId && ids.includes(p.folderId))
    const innerCards = innerPageList.reduce((n, p) => n + p.cards, 0)
    const parts = [
      innerFolders && plural(innerFolders, "folder"),
      innerPageList.length && plural(innerPageList.length, "page"),
      innerCards && plural(innerCards, "card"),
    ].filter((x): x is string => !!x)
    setDeleting({
      kind: "folder",
      id: m.folder.id,
      name: m.folder.name,
      detail: parts.length ? `This also deletes ${list(parts)} inside it. You can't undo this.` : "This folder is empty.",
    })
  }

  async function moveTo(target: string | null) {
    if (!moving) return
    const res = moving.kind === "folder" ? await moveFolderAction(moving.id, target) : await movePageAction(moving.id, target)
    if (!res.ok) return toast(res.error)
    if (target) setOpen(target, true)
    setMoving(null)
    router.refresh()
  }

  // Where a folder can't move: into itself or a folder inside it.
  const blocked = new Set(moving?.kind === "folder" ? inside(moving.id) : [])
  const moveTargets = (parentId: string | null, depth: number): { folder: LibraryFolder; depth: number }[] =>
    foldersIn(parentId)
      .filter((f) => !blocked.has(f.id))
      .flatMap((f) => [{ folder: f, depth }, ...moveTargets(f.id, depth + 1)])

  return (
    <div className="mx-auto grid w-full max-w-[640px] grid-cols-[minmax(0,1fr)] gap-10 pb-6">
      <h1 className="text-[28px] leading-tight font-medium tracking-tight">Library</h1>

      <div className="-mt-2 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Press>
          <Link
            href="/new"
            className="relative inline-flex h-12 items-center gap-2 rounded-lg px-6 font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Outline strong />
            <Plus className="size-4" /> New page
          </Link>
        </Press>
        <button
          type="button"
          onClick={() => setNaming({ mode: "new", parentId: null })}
          className="inline-flex h-12 items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <FolderPlus className="size-4" /> New folder
        </button>
      </div>

      {empty ? (
        // Only while the Library is empty, so the top stays two buttons. Later it lives on You.
        <Link href="/import" className="-mt-7 inline-flex h-11 w-fit items-center text-muted-foreground transition-colors hover:text-foreground">
          Import from Notion or Obsidian
        </Link>
      ) : (
        <ul role="tree" aria-label="Library" className="-mx-2.5 grid grid-cols-[minmax(0,1fr)] gap-px">
          {rows(null, 0)}
        </ul>
      )}

      {/* Hold menu: one sheet with the few things you can do to this folder or page. */}
      <PickSheet
        open={!!menu}
        onOpenChange={(o) => !o && setMenu(null)}
        title={menu?.kind === "folder" ? menu.folder.name : (menu?.page.title ?? "")}
        description="What to do with it"
      >
        {menu?.kind === "folder" && (
          <>
            {/* Before a test: every card in this folder (and the folders inside it), not only the ones due. */}
            {folderCardCount(menu.folder.id) > 0 && (
              <Link href={`/review?folder=${menu.folder.id}`} className={menuRow}>
                <Layers className="size-[18px] text-muted-foreground" /> Review all now
              </Link>
            )}
            <Link href={`/new?folder=${menu.folder.id}`} className={menuRow} onClick={() => setOpen(menu.folder.id, true)}>
              <FilePlus className="size-[18px] text-muted-foreground" /> New page
            </Link>
            <button type="button" className={menuRow} onClick={() => {
                setNaming({ mode: "new", parentId: menu.folder.id })
                setMenu(null)
              }}>
              <FolderPlus className="size-[18px] text-muted-foreground" /> New folder
            </button>
            <button type="button" className={menuRow} onClick={() => {
                setNaming({ mode: "rename", folder: menu.folder })
                setMenu(null)
              }}>
              <Pencil className="size-[18px] text-muted-foreground" /> Rename
            </button>
          </>
        )}
        {menu && (
          <>
            <button
              type="button"
              className={menuRow}
              onClick={() => {
                setMoving(
                  menu.kind === "folder"
                    ? { kind: "folder", id: menu.folder.id, name: menu.folder.name, from: menu.folder.parentId }
                    : { kind: "page", id: menu.page.id, name: menu.page.title, from: menu.page.folderId },
                )
                setMenu(null)
              }}
            >
              <FolderInput className="size-[18px] text-muted-foreground" /> Move
            </button>
            <button type="button" className={menuRow} onClick={() => {
                askDelete(menu)
                setMenu(null)
              }}>
              <Trash2 className="size-[18px] text-muted-foreground" /> Delete
            </button>
          </>
        )}
      </PickSheet>

      <PickSheet open={!!moving} onOpenChange={(o) => !o && setMoving(null)} title="Move to" description={`Pick where ${moving?.name ?? "it"} goes`}>
        <div className="grid max-h-[60svh] overflow-y-auto">
          <MoveRow label="Library" icon={Library} depth={0} here={moving?.from === null} onPick={() => moveTo(null)} />
          {moveTargets(null, 1).map(({ folder, depth }) => (
            <MoveRow key={folder.id} label={folder.name} icon={Folder} depth={depth} here={moving?.from === folder.id} onPick={() => moveTo(folder.id)} />
          ))}
        </div>
      </PickSheet>

      <NameDialog
        // A fresh box each time it opens, so it never starts with the last name typed.
        key={naming ? (naming.mode === "rename" ? `rename-${naming.folder.id}` : `new-${naming.parentId}`) : "closed"}
        open={!!naming}
        onOpenChange={(o) => !o && setNaming(null)}
        title={naming?.mode === "rename" ? "Rename folder" : "New folder"}
        initial={naming?.mode === "rename" ? naming.folder.name : ""}
        placeholder="Biology"
        submitLabel={naming?.mode === "rename" ? "Rename" : "Create"}
        onSubmit={async (name) => {
          if (!naming) return
          const res = naming.mode === "rename" ? await renameFolderAction(naming.folder.id, name) : await createFolderAction(naming.parentId, name)
          if (!res.ok) return res.error
          if (naming.mode === "new" && naming.parentId) setOpen(naming.parentId, true)
          router.refresh()
        }}
      />

      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete "${deleting?.name ?? ""}"?`}
        description={deleting?.detail ?? ""}
        onConfirm={async () => {
          if (!deleting) return
          if (deleting.kind === "folder") await deleteFolderAction(deleting.id)
          else await deletePageAction(deleting.id)
          router.refresh()
        }}
      />
    </div>
  )
}

function FolderRow({ folder, depth, isOpen, onHold }: { folder: LibraryFolder; depth: number; isOpen: boolean; onHold: () => void }) {
  const hold = useHold(onHold)
  return (
    <button type="button" {...hold} onClick={() => setOpen(folder.id, !isOpen)} className={cn(row, "font-medium")} style={indent(depth)}>
      {isOpen ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
      <Folder className="size-[18px] shrink-0" />
      <span className="min-w-0 flex-1 truncate">{folder.name}</span>
    </button>
  )
}

function PageRow({ page, depth, onHold }: { page: LibraryPage; depth: number; onHold: () => void }) {
  const hold = useHold(onHold)
  return (
    <Link href={`/p/${page.id}`} {...hold} draggable={false} className={row} style={indent(depth)}>
      <span className="w-4 shrink-0" />
      <FileText className="size-[18px] shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{page.title}</span>
    </Link>
  )
}

function MoveRow({ label, icon: Icon, depth, here, onPick }: { label: string; icon: typeof Folder; depth: number; here: boolean; onPick: () => void }) {
  return (
    <button type="button" disabled={here} onClick={onPick} className={menuRow} style={{ paddingLeft: 14 + depth * 20 }}>
      <Icon className="size-[18px] shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {here && <Check className="size-4 shrink-0 text-muted-foreground" aria-label="It's here now" />}
    </button>
  )
}
