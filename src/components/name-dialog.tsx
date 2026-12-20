"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import { Loader2 } from "lucide-react"
import { penButton, penPanel, quietButton } from "@/components/pen"
import { Outline, PenBox, PenLine } from "@/components/scribbles"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

interface Props {
  title: string
  description?: string
  initial?: string
  placeholder?: string
  submitLabel: string
  /** Return an error message to keep the dialog open. */
  onSubmit: (name: string) => Promise<string | void>
  /** Opens the dialog on click. Leave out and pass `open` to control it from outside. */
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/** A small dialog that asks for one name: new section, rename topic, and so on. */
export function NameDialog({ title, description, initial = "", placeholder, submitLabel, onSubmit, trigger, ...control }: Props) {
  const [ownOpen, setOwnOpen] = useState(false)
  const open = control.open ?? ownOpen
  const [value, setValue] = useState(initial)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function setOpen(next: boolean) {
    if (next) {
      setValue(initial)
      setError(null)
    }
    setOwnOpen(next)
    control.onOpenChange?.(next)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const name = value.trim()
    if (!name) return setError("Give it a name.")
    if (name.length > 80) return setError("Keep it under 80 characters.")
    setPending(true)
    try {
      const problem = await onSubmit(name)
      if (problem) setError(problem)
      else setOpen(false)
    } catch {
      setError("Something went wrong. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent showCloseButton={false} className={`${penPanel} sm:max-w-md`}>
        <PenBox />
        <form onSubmit={submit} className="grid gap-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-medium">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="grid gap-2">
            <span className="relative">
              <input
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={placeholder}
                aria-label={title}
                className="peer h-12 w-full min-w-0 bg-transparent px-0.5 text-base outline-none placeholder:text-muted-foreground/60"
              />
              <PenLine />
            </span>
            {error && (
              <p role="alert" className="text-sm">
                {error}
              </p>
            )}
          </div>
          <div className="flex items-center justify-end gap-6">
            <DialogClose className={quietButton}>Cancel</DialogClose>
            <button type="submit" disabled={pending} className={penButton}>
              <Outline strong />
              {pending && <Loader2 className="size-4 animate-spin" />} {submitLabel}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
