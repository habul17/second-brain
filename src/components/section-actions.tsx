"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowDown, ArrowUp, Loader2, MoreHorizontal, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react"
import {
  createTopicAction,
  deleteSectionAction,
  renameSectionAction,
  reorderSectionsAction,
  setSectionPausedAction,
} from "@/actions/library"
import { AlertDialog as AlertDialogPrimitive } from "radix-ui"
import { cn } from "cn"
import { NameDialog } from "@/components/name-dialog"
import { penButton, penPanel, quietButton } from "@/components/pen"
import { Outline, PenBox } from "@/components/scribbles"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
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
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className={penPanel}>
        <PenBox />
        <AlertDialogHeader className="grid-rows-none place-items-start gap-2 text-left">
          <AlertDialogTitle className="text-lg font-medium">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-pretty">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex items-center justify-end gap-6">
          <AlertDialogPrimitive.Cancel disabled={pending} className={quietButton}>
            Keep it
          </AlertDialogPrimitive.Cancel>
          <button
            type="button"
            disabled={pending}
            className={cn(penButton, "text-bad")}
            onClick={async () => {
              setPending(true)
              try {
                await onConfirm()
                onOpenChange(false)
              } finally {
                setPending(false)
              }
            }}
          >
            <Outline />
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete
          </button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

export function SectionMenu({
  section,
  order,
  topicCount,
  noteCount,
}: {
  section: { id: string; name: string; paused: boolean }
  /** Every section id, top to bottom, for moving this one. */
  order: string[]
  topicCount: number
  noteCount: number
}) {
  const router = useRouter()
  const [renaming, setRenaming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const index = order.indexOf(section.id)

  async function move(by: -1 | 1) {
    const next = [...order]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    await reorderSectionsAction(next)
    router.refresh()
  }

  async function setPaused(paused: boolean) {
    await setSectionPausedAction(section.id, paused)
    router.refresh()
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Section options" className="max-sm:size-8 max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none dark:max-sm:bg-transparent">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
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
          noteCount > 0
            ? `This deletes ${plural(topicCount, "topic")} and ${plural(noteCount, "note")}, with all their review history. You can't undo this.`
            : "This section is empty. You can't undo this."
        }
        onConfirm={() => deleteSectionAction(section.id)}
      />
    </>
  )
}

export function NewTopicButton({ sectionId, size = "default" }: { sectionId: string; size?: "default" | "lg" | "hand" }) {
  const router = useRouter()
  return (
    <NameDialog
      title="New topic"
      description="A topic groups related notes, like React or Two pointers. It can hold subtopics too."
      placeholder="React"
      submitLabel="Create topic"
      onSubmit={async (name) => {
        await createTopicAction(sectionId, name)
        router.refresh()
      }}
      trigger={
        size === "hand" ? (
          <button type="button" className="rounded-md text-[0.95rem] whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground">
            + New topic
          </button>
        ) : size === "lg" ? (
          <Button size="lg" className="h-11 px-5 text-base">
            <Plus /> New topic
          </Button>
        ) : (
          <Button variant="outline" aria-label="New topic">
            <Plus /> <span className="max-sm:hidden">New topic</span>
          </Button>
        )
      }
    />
  )
}
