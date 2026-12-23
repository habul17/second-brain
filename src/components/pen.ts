/*
 * How things that open on top of a page look. Used by the base parts in components/ui, so every pop-up and menu matches.
 */

/** Behind a pop-up: the page dims. No blur: it makes cheap phones stutter. */
export const scrim =
  "fixed inset-0 isolate z-50 bg-scrim duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"

/** A pop-up: no fill or shadow, a hand-drawn grey box (PenBox, drawn by the part itself) around it. */
export const panel =
  "fixed top-1/2 left-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 grid-cols-[minmax(0,1fr)] gap-6 bg-background p-6 text-foreground outline-none duration-150 sm:p-7 [@media(max-height:30rem)]:max-h-[calc(100svh-1rem)] [@media(max-height:30rem)]:overflow-y-auto data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"

/** A menu that drops from a button (⋯, a picker): filled, because it floats over words. */
export const menu =
  "z-50 overflow-x-hidden overflow-y-auto rounded-lg bg-popover p-1.5 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2"

/** One line of a menu: tall enough for a finger. */
export const menuItem =
  "relative flex min-h-11 w-full cursor-default items-center gap-3 rounded-md px-3 text-base outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
