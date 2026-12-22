"use client"

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react"
import { Info as InfoIcon } from "lucide-react"
import { cn } from "cn"
import { Popover as PopoverPrimitive } from "radix-ui"
import { IconButton } from "@/components/kit"
import { menu } from "@/components/pen"

/**
 * An "i" in a circle: the only place the app explains itself. Tap it, or rest the mouse on it, and a small box explains.
 * `about` is what it explains ("Weak spots"), read out by screen readers.
 */
export function Info({ about, className, children }: { about: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  // Opened by the mouse resting on it: closes when the mouse leaves. A tap keeps it open until the next tap.
  const hovering = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  function enter(e: PointerEvent) {
    if (e.pointerType !== "mouse") return
    clearTimeout(timer.current)
    if (open) return
    timer.current = setTimeout(() => {
      hovering.current = true
      setOpen(true)
    }, 100)
  }
  function leave(e: PointerEvent) {
    if (e.pointerType !== "mouse") return
    clearTimeout(timer.current)
    // A moment's grace, to move the mouse from the "i" into the box.
    if (hovering.current) timer.current = setTimeout(() => setOpen(false), 150)
  }

  return (
    <PopoverPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        clearTimeout(timer.current)
        // A click on the "i" while hovering keeps the box open instead of closing it.
        const keep = !next && hovering.current
        hovering.current = false
        setOpen(next || keep)
      }}
    >
      <PopoverPrimitive.Trigger asChild>
        <IconButton ref={trigger} label={`About ${about}`} onPointerEnter={enter} onPointerLeave={leave} className={cn("-my-2.5 [&_svg]:size-4", className)}>
          <InfoIcon />
        </IconButton>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          aria-label={`About ${about}`}
          align="start"
          collisionPadding={16}
          onPointerEnter={enter}
          onPointerLeave={leave}
          // The mouse only passing by must not move the cursor out of what you're typing in.
          onOpenAutoFocus={(e) => hovering.current && e.preventDefault()}
          onCloseAutoFocus={(e) => hovering.current && e.preventDefault()}
          onEscapeKeyDown={() => (hovering.current = false)}
          onInteractOutside={(e) => {
            if (!trigger.current?.contains(e.target as Node)) hovering.current = false
          }}
          className={cn(menu, "grid w-fit max-w-72 gap-2 px-4 py-3 text-base leading-relaxed outline-none")}
        >
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}

/** A heading or a line with its "i" right after it. */
export function WithInfo({ about, info, className, children }: { about: string; info: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 items-center", className)}>
      {children}
      <Info about={about}>{info}</Info>
    </div>
  )
}
