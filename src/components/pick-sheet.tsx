"use client"

import { cn } from "cn"
import { Chevron, GroupLabel, MenuRow } from "@/components/kit"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

interface SheetProps {
  title: React.ReactNode
  /** Read by screen readers only; the sheet itself stays quiet. */
  description: string
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  children: React.ReactNode
}

/** A pop-up list of choices: near the top on a laptop, at the bottom on a phone, where your thumb is. */
export function PickSheet({ title, description, trigger, open, onOpenChange, children }: SheetProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        showCloseButton={false}
        className={cn("gap-2 px-3 pt-6 pb-4 sm:top-28 sm:max-w-md sm:translate-y-0 sm:px-3 sm:pt-6 sm:pb-4", "max-sm:top-auto max-sm:bottom-[max(1rem,env(safe-area-inset-bottom))] max-sm:translate-y-0")}
      >
        <DialogTitle className="px-4">{title}</DialogTitle>
        <DialogDescription className="sr-only">{description}</DialogDescription>
        {/* relative: the choices sit above the pen box, and only they scroll. */}
        <div className="relative -m-1 grid max-h-[calc(100svh-8rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto p-1">{children}</div>
      </DialogContent>
    </Dialog>
  )
}

/** A choice that opens a page: name (and an optional detail under it), a quiet value on the right, an arrow. */
export function PickRow({ href, name, detail, value, onClick }: { href: string; name: string; detail?: string; value?: string; onClick?: () => void }) {
  return (
    <MenuRow href={href} onClick={onClick} className="py-2.5">
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate">{name}</span>
        {detail && <span className="text-sm text-muted-foreground">{detail}</span>}
      </span>
      {value && <span className="shrink-0 text-muted-foreground tabular-nums">{value}</span>}
      <Chevron />
    </MenuRow>
  )
}

/** A small label that groups PickRows. */
export function PickGroup({ children }: { children: React.ReactNode }) {
  return <GroupLabel className="px-4 pt-3 pb-1">{children}</GroupLabel>
}
