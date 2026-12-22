"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import { Info } from "@/components/info"
import { ErrorText, PenButton, PenInput, QuietButton } from "@/components/kit"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

interface Props {
  title: string
  /** What this is, behind an "i" next to the title. */
  info?: string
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
export function NameDialog({ title, info, initial = "", placeholder, submitLabel, onSubmit, trigger, ...control }: Props) {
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
      <DialogContent showCloseButton={false} aria-describedby={undefined}>
        <form onSubmit={submit} className="relative grid gap-6">
          <DialogHeader>
            <div className="flex items-center">
              <DialogTitle>{title}</DialogTitle>
              {info && <Info about={title}>{info}</Info>}
            </div>
          </DialogHeader>
          <div className="grid gap-2">
            <PenInput autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} aria-label={title} />
            <ErrorText>{error}</ErrorText>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <QuietButton>Cancel</QuietButton>
            </DialogClose>
            <PenButton main type="submit" busy={pending}>
              {submitLabel}
            </PenButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
