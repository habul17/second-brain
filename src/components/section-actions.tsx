"use client"

import { useState } from "react"
import { unstable_rethrow, useRouter } from "next/navigation"
import { ArrowDown, ArrowUp, Ellipsis, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import {
  createTopicAction,
  deleteSectionAction,
  renameSectionAction,
  reorderSectionsAction,
  setSectionPausedAction,
} from "@/actions/library"
import { ErrorText, IconButton, PenButton, QuietButton } from "@/components/kit"
import { NameDialog } from "@/components/name-dialog"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/** "Delete X?" with a clear warning. The action runs while the dialog shows a spinner. */
export function ConfirmDelete({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  onConfirm: () => Promise<void>
}) {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setFailed(false)
        onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {failed && <ErrorText>That didn&apos;t work. Check your connection.</ErrorText>}
        <div className="relative flex items-center justify-end gap-6">
          <AlertDialogCancel asChild>
            <QuietButton disabled={pending}>Keep it</QuietButton>
          </AlertDialogCancel>
          <PenButton
            danger
            busy={pending}
            onClick={async () => {
              setPending(true)
              setFailed(false)
              try {
                await onConfirm()
                onOpenChange(false)
              } catch (e) {
                // "Go to another page" also arrives as an error: that one is Next's own.
                unstable_rethrow(e)
                setFailed(true)
              } finally {
                setPending(false)
              }
            }}
          >
            {!pending && <Trash2 className="size-4" />} Delete
          </PenButton>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const FAILED = "That didn't work. Check your connection."

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** "3 notes and 2 archived notes": archived ones are out of sight, but deleting takes them too. */
export const withArchived = (notes: number, archived: number) =>
  [notes > 0 && plural(notes, "note"), archived > 0 && plural(archived, "archived note")].filter(Boolean).join(" and ")

export function SectionMenu({
  section,
  order,
  topicCount,
  noteCount,
  archivedCount,
}: {
  section: { id: string; name: string; paused: boolean }
  /** Every section id, top to bottom, for moving this one. */
  order: string[]
  topicCount: number
  noteCount: number
  archivedCount: number
}) {
  const router = useRouter()
  const [renaming, setRenaming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const index = order.indexOf(section.id)

  async function move(by: -1 | 1) {
    const next = [...order]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    await reorderSectionsAction(next).catch(() => toast(FAILED))
    router.refresh()
  }

  async function setPaused(paused: boolean) {
    await setSectionPausedAction(section.id, paused).catch(() => toast(FAILED))
    router.refresh()
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton label="Section options" edge="end">
            <Ellipsis />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setRenaming(true)}>
            <Pencil /> Rename section
          </DropdownMenuItem>
          {index > 0 && (
            <DropdownMenuItem onSelect={() => move(-1)}>
              <ArrowUp /> Move earlier
            </DropdownMenuItem>
          )}
          {index >= 0 && index < order.length - 1 && (
            <DropdownMenuItem onSelect={() => move(1)}>
              <ArrowDown /> Move later
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          {section.paused ? (
            <DropdownMenuItem onSelect={() => setPaused(false)}>
              <Play /> Resume reviews
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setPaused(true)}>
              <Pause /> Pause reviews
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
            <Trash2 /> Delete section
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <NameDialog
        open={renaming}
        onOpenChange={setRenaming}
        title="Rename section"
        initial={section.name}
        submitLabel="Save"
        onSubmit={async (name) => {
          await renameSectionAction(section.id, name)
          router.refresh()
        }}
      />
      <ConfirmDelete
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete "${section.name}"?`}
        description={
          noteCount + archivedCount > 0
            ? `This deletes ${plural(topicCount, "topic")} and ${withArchived(noteCount, archivedCount)}, with all their review history. You can't undo this.`
            : "This section is empty. You can't undo this."
        }
        onConfirm={() => deleteSectionAction(section.id)}
      />
    </>
  )
}

/** `main`: the one thing to do in a section that is still empty. */
export function NewTopicButton({ sectionId, main }: { sectionId: string; main?: boolean }) {
  const router = useRouter()
  return (
    <NameDialog
      title="New topic"
      info="A topic groups related notes, like React or Two pointers. It can hold subtopics too."
      placeholder="React"
      submitLabel="Create topic"
      onSubmit={async (name) => {
        await createTopicAction(sectionId, name)
        router.refresh()
      }}
      trigger={
        main ? (
          <PenButton main>
            <Plus className="size-4" /> New topic
          </PenButton>
        ) : (
          <QuietButton>
            <Plus className="size-4" /> New topic
          </QuietButton>
        )
      }
    />
  )
}
