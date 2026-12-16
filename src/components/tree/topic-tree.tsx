"use client"

import { useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Archive, ChevronDown, ChevronRight, Flame, Folder, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react"
import { cn } from "cn"
import { Underline } from "@/components/scribbles"
import { archiveTopicAction, createTopicAction, deleteTopicAction, renameTopicAction } from "@/actions/library"
import { archiveWithUndo } from "@/components/note/archive"
import { NameDialog } from "@/components/name-dialog"
import { ConfirmDelete } from "@/components/section-actions"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { KIND_ICON } from "@/lib/icons"
import type { TreeTopic } from "@/server/topics"

// Which folders are open, kept in this browser so the tree looks the same next visit.
const KEY = "sb:open-topics"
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

function setOpen(id: string, open: boolean) {
  const ids = new Set(readOpen().split(",").filter(Boolean))
  if (open) ids.add(id)
  else ids.delete(id)
  try {
    localStorage.setItem(KEY, [...ids].join(","))
  } catch {}
  listeners.forEach((fn) => fn())
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

interface Props {
  sectionId: string
  topics: TreeTopic[]
  /** The note being read: highlighted, and its folders open. */
  activeNoteId?: string
  /** Smaller rows for the note page's sidebar. */
  compact?: boolean
  /** Folder menus (new note, new subtopic, rename, delete). */
  editable?: boolean
  onNavigate?: () => void
}

/** Section › Topic › Subtopic › Note as one folder tree. */
export function TopicTree({ sectionId, topics, activeNoteId, compact, editable, onNavigate }: Props) {
  const stored = useSyncExternalStore(subscribe, readOpen, () => "")
  const open = new Set(stored.split(",").filter(Boolean))
  const activeTopic = topics.find((t) => t.notes.some((n) => n.id === activeNoteId))
  if (activeTopic) {
    open.add(activeTopic.id)
    if (activeTopic.parentId) open.add(activeTopic.parentId)
  }

  const childrenOf = (id: string | null) => topics.filter((t) => t.parentId === id)
  const notesIn = (t: TreeTopic) => [t, ...childrenOf(t.id)].flatMap((x) => x.notes)
  const indent = (depth: number) => ({ paddingLeft: compact ? 8 + depth * 16 : 10 + depth * 22 })
  const row = cn("flex items-center rounded-[9px] pr-2.5 transition-colors hover:bg-accent", compact ? "min-h-10 gap-2 text-[0.93rem]" : "min-h-[42px] gap-[9px]")

  function folder(t: TreeTopic, depth: number): React.ReactNode {
    const isOpen = open.has(t.id)
    const all = notesIn(t)
    const due = all.filter((n) => n.due).length
    const subtopics = childrenOf(t.id)
    return (
      <div key={t.id} role="treeitem" aria-expanded={isOpen} aria-selected={false} className={cn("grid grid-cols-[minmax(0,1fr)] gap-px", compact && depth === 0 && "mt-4 first:mt-0")}>
        <div className={cn(row, "group font-bold")} style={indent(depth)}>
          <button type="button" onClick={() => setOpen(t.id, !isOpen)} className="flex min-w-0 flex-1 items-center gap-[inherit] self-stretch text-left">
            {isOpen ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
            {!compact && <Folder className="size-4 shrink-0" />}
            <span className="min-w-0 flex-1 truncate">{t.name}</span>
            {!compact && (
              <span className="text-[0.84rem] font-normal whitespace-nowrap text-muted-foreground tabular-nums">
                {plural(all.length, "note")}
                {due > 0 && ` · ${due} due`}
              </span>
            )}
          </button>
          {editable && <FolderMenu sectionId={sectionId} topic={t} depth={depth} noteCount={all.length} hasSubtopics={subtopics.length > 0} />}
        </div>
        {isOpen && (
          <div role="group" className="grid grid-cols-[minmax(0,1fr)] gap-px">
            {subtopics.map((c) => folder(c, depth + 1))}
            {t.notes.map((n) => {
              const Icon = KIND_ICON[n.kind]
              const active = n.id === activeNoteId
              return (
                <Link
                  key={n.id}
                  href={`/n/${n.id}`}
                  role="treeitem"
                  aria-selected={active}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  className={cn(row, compact ? (active ? "font-semibold" : "text-muted-foreground hover:text-foreground") : active && "bg-accent font-bold shadow-[inset_3px_0_0_var(--foreground)]")}
                  style={indent(depth + 1)}
                >
                  <span className="w-4 shrink-0" />
                  <Icon className={cn("size-4 shrink-0", !active && "text-muted-foreground")} />
                  <span className="relative min-w-0 flex-1">
                    <span className="block truncate">{n.title}</span>
                    {compact && active && <Underline className="absolute -bottom-1.5 left-0 h-2.5 w-[min(100%,11rem)]" />}
                  </span>
                  {n.weak && (
                    <span className="flex shrink-0 items-center gap-1 rounded-md border px-1.5 text-[0.72rem] font-semibold text-muted-foreground">
                      <Flame className="size-[11px]" /> weak
                    </span>
                  )}
                  {n.due && <span className="shrink-0 rounded-md bg-foreground px-1.5 text-[0.72rem] font-bold text-background">due</span>}
                </Link>
              )
            })}
            {!subtopics.length && !t.notes.length && (
              <Link href={`/new?topic=${t.id}`} className={cn(row, "text-muted-foreground")} style={indent(depth + 1)}>
                <span className="w-4 shrink-0" />
                <Plus className="size-4 shrink-0" /> New note
              </Link>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div role="tree" className="grid grid-cols-[minmax(0,1fr)] gap-px">
      {childrenOf(null).map((t) => folder(t, 0))}
    </div>
  )
}

type Target = { topic: TreeTopic; noteCount: number; hasSubtopics: boolean }

export function FolderMenu({
  sectionId,
  topic,
  depth,
  noteCount,
  hasSubtopics,
  shown,
  subtopics,
}: {
  sectionId: string
  topic: TreeTopic
  depth: number
  noteCount: number
  hasSubtopics: boolean
  /** Always visible, not only on hover. */
  shown?: boolean
  /** Phones: the subtopics' own actions, listed in this menu instead of a menu on each subtopic. */
  subtopics?: TreeTopic[]
}) {
  const router = useRouter()
  const self: Target = { topic, noteCount, hasSubtopics }
  const [adding, setAdding] = useState(false)
  const [renaming, setRenaming] = useState<Target | null>(null)
  const [deleting, setDeleting] = useState<Target | null>(null)
  const archive = (t: Target) => archiveWithUndo(() => archiveTopicAction(t.topic.id), router, `every note in ${t.topic.name}`)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`${topic.name} options`}
            className={cn(!shown && "opacity-0", "group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100")}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem asChild>
            <Link href={`/new?topic=${topic.id}`}>
              <Plus /> New note
            </Link>
          </DropdownMenuItem>
          {depth === 0 && (
            <DropdownMenuItem onSelect={() => setAdding(true)}>
              <Folder /> New subtopic
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setRenaming(self)}>
            <Pencil /> Rename
          </DropdownMenuItem>
          {noteCount > 0 && (
            <DropdownMenuItem onSelect={() => archive(self)}>
              <Archive /> Archive all notes
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(self)}>
            <Trash2 /> Delete
          </DropdownMenuItem>
          {subtopics?.map((sub) => {
            const target: Target = { topic: sub, noteCount: sub.notes.length, hasSubtopics: false }
            return (
              <DropdownMenuGroup key={sub.id} className="sm:hidden">
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="truncate text-xs text-muted-foreground">{sub.name}</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link href={`/new?topic=${sub.id}`}>
                    <Plus /> New note
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setRenaming(target)}>
                  <Pencil /> Rename
                </DropdownMenuItem>
                {target.noteCount > 0 && (
                  <DropdownMenuItem onSelect={() => archive(target)}>
                    <Archive /> Archive all notes
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(target)}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </DropdownMenuGroup>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <NameDialog
        open={adding}
        onOpenChange={setAdding}
        title={`New subtopic in ${topic.name}`}
        placeholder="Hooks"
        submitLabel="Create"
        onSubmit={async (name) => {
          await createTopicAction(sectionId, name, topic.id)
          setOpen(topic.id, true)
          router.refresh()
        }}
      />
      <NameDialog
        key={renaming?.topic.id}
        open={!!renaming}
        onOpenChange={(open) => !open && setRenaming(null)}
        title="Rename"
        initial={renaming?.topic.name ?? ""}
        submitLabel="Save"
        onSubmit={async (name) => {
          if (!renaming) return
          await renameTopicAction(renaming.topic.id, name)
          router.refresh()
        }}
      />
      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete "${deleting?.topic.name ?? ""}"?`}
        description={
          deleting && deleting.noteCount > 0
            ? `This deletes ${plural(deleting.noteCount, "note")} inside it${deleting.hasSubtopics ? " and its subtopics" : ""}, with their review history. You can't undo this.`
            : "It's empty. You can't undo this."
        }
        onConfirm={async () => {
          if (!deleting) return
          await deleteTopicAction(deleting.topic.id)
          router.refresh()
        }}
      />
    </>
  )
}
