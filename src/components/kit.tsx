import Link from "next/link"
import type { ComponentProps, ComponentType, MouseEvent, ReactNode } from "react"
import { ChevronRight, Loader2 } from "lucide-react"
import { cn } from "cn"
import { Logo } from "@/components/logo"
import { Rays } from "@/components/rays"
import { Outline, PenLine } from "@/components/scribbles"

/*
 * The design system's parts. Every screen is built from these, in both apps (the owner's and everyone else's).
 * The rules, and when to use which part: DESIGN.md. `pnpm check:design` finds anything drawn by hand instead.
 */

/* ---------- Things you tap ---------- */

type TapProps = Omit<ComponentProps<"button">, "onClick"> & {
  /** Goes to a page: a link. Without it: a button. */
  href?: string
  /** With `href`: saves the file instead of opening a page. */
  download?: boolean
  /** With `href`: another website, in a new tab. */
  external?: boolean
  onClick?: (e: MouseEvent<HTMLElement>) => void
}

/** A link when it goes somewhere, a button when it does something. Never styled here. */
function Tap({ href, download, external, type = "button", disabled, ref, ...props }: TapProps) {
  if (href !== undefined && (download || external)) {
    return <a href={href} download={download} {...(external && { target: "_blank", rel: "noreferrer noopener" })} {...(props as Omit<ComponentProps<"a">, "href">)} />
  }
  if (href !== undefined) return <Link href={href} {...(props as Omit<ComponentProps<typeof Link>, "href">)} />
  return <button ref={ref} type={type} disabled={disabled} {...props} />
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 aria-hidden="true" className={cn("size-4 animate-spin", className)} />
}

/**
 * A button in a hand-drawn box. `main`: the white pen, for the one main thing on a screen; the rest are thin grey.
 * `wide`: full width and a little taller, for a screen with one thing to do ("phone": full width on a phone only).
 */
export function PenButton({
  main,
  wide,
  danger,
  busy,
  disabled,
  className,
  children,
  ...props
}: TapProps & { main?: boolean; wide?: boolean | "phone"; danger?: boolean; busy?: boolean }) {
  return (
    <Tap
      disabled={disabled || busy}
      className={cn(
        "group press relative inline-flex items-center justify-center gap-2 rounded-lg px-6 font-medium whitespace-nowrap disabled:opacity-60",
        wide ? "h-14 w-full" : "h-12",
        wide === "phone" && "sm:w-fit sm:min-w-64",
        danger && "text-bad",
        className,
      )}
      {...props}
    >
      <Outline strong={main} />
      {busy && <Spinner />}
      {children}
    </Tap>
  )
}

/** Plain grey words you can tap: the second choice on a screen. `strong`: white, for Done at the top of a writer. */
export function QuietButton({ strong, className, ...props }: TapProps & { strong?: boolean }) {
  return (
    <Tap
      className={cn(
        "-mx-2 inline-flex h-11 w-fit items-center gap-2 rounded-lg px-2 whitespace-nowrap transition-colors disabled:opacity-60",
        strong ? "font-medium" : "text-muted-foreground hover:text-foreground",
        className,
      )}
      {...props}
    />
  )
}

/** A round icon you can tap, always big enough for a finger. `edge` lines the icon itself up with the side of the page. */
export function IconButton({ label, edge, className, ...props }: TapProps & { label: string; edge?: "start" | "end" }) {
  return (
    <Tap
      aria-label={label}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground disabled:opacity-60 [&_svg:not([class*='size-'])]:size-5",
        edge === "start" && "-ml-3",
        edge === "end" && "-mr-3",
        className,
      )}
      {...props}
    />
  )
}

/** A link inside a sentence. */
export function TextLink({ className, ...props }: TapProps) {
  return <Tap className={cn("rounded-sm underline decoration-mark underline-offset-4 hover:decoration-2 disabled:opacity-60", className)} {...props} />
}

/* ---------- Words ---------- */

/** The name of the screen: one per page. */
export function PageTitle({ className, ...props }: ComponentProps<"h1">) {
  return <h1 className={cn("type-title", className)} {...props} />
}

/** "Done!", with the three pen strokes beside it. */
export function DoneTitle({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <PageTitle>{children}</PageTitle>
      <Rays className="mb-7 h-6 w-12" />
    </div>
  )
}

/** The name of a part of the page. */
export function SectionHeading({ className, ...props }: ComponentProps<"h2">) {
  return <h2 className={cn("type-heading", className)} {...props} />
}

/** A small grey name over a few rows or fields. */
export function GroupLabel({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("text-sm text-muted-foreground", className)} {...props} />
}

export function ErrorText({ className, children }: { className?: string; children?: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className={cn("text-sm text-bad", className)}>
      {children}
    </p>
  )
}

/* ---------- Rows ---------- */

type Icon = ComponentType<{ className?: string }>

/** Rows with a hairline between them. `framed` adds one above and below, for rows with no heading over them. */
export function Rows({ framed, className, ...props }: ComponentProps<"div"> & { framed?: boolean }) {
  return <div className={cn("grid grid-cols-[minmax(0,1fr)] divide-y", framed && "border-y", className)} {...props} />
}

/** One line of a list: the name on the left, its value or control on the right. With `href` or `onClick` all of it can be tapped. `info` is an <Info>, only on a row that isn't tapped as a whole. `wrap` is for a note's name: a long one goes onto a second line. */
export function Row({
  icon: Icon,
  label,
  info,
  wrap,
  quiet,
  href,
  onClick,
  children,
  ...props
}: Omit<TapProps, "children"> & { icon?: Icon; label: string; info?: ReactNode; wrap?: boolean; quiet?: boolean; children?: ReactNode }) {
  const className = "flex min-h-14 w-full min-w-0 items-center gap-3 py-2 text-left"
  const body = (
    <>
      {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
      {/* min-w-min: the label never shrinks away; a long value (an email) is cut short instead.
          The label stays on one line and is never cut: a cut-off label (truncate) let a long email squeeze it to nothing. */}
      <span className={cn("flex flex-1 items-center", wrap ? "min-w-0" : "min-w-min")}>
        <span className={cn("transition-colors", wrap ? "min-w-0 wrap-anywhere" : "whitespace-nowrap", quiet && "text-muted-foreground group-hover:text-foreground")}>{label}</span>
        {info}
      </span>
      {children}
    </>
  )
  if (href === undefined && !onClick) return <div className={className}>{body}</div>
  return (
    <Tap href={href} onClick={onClick} className={cn(className, "group")} {...props}>
      {body}
    </Tap>
  )
}

/** The grey value on the right of a row. */
export function Value({ children }: { children: ReactNode }) {
  return <span className="min-w-0 truncate text-muted-foreground">{children}</span>
}

/** The small arrow at the end of a row that opens something. */
export function Chevron() {
  return <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
}

/** One choice in a pop-up list. */
export function MenuRow({ icon: Icon, className, children, ...props }: TapProps & { icon?: Icon }) {
  return (
    <Tap
      className={cn("flex min-h-12 w-full items-center gap-3 rounded-lg px-4 text-left transition-colors hover:bg-accent disabled:opacity-60", className)}
      {...props}
    >
      {Icon && <Icon className="size-[18px] shrink-0 text-muted-foreground" />}
      {children}
    </Tap>
  )
}

/**
 * Two to five words you switch between, the open one underlined. The left and right arrow keys move between them.
 * Used for the parts of a note and, on a phone, for a problem and your work.
 */
export function Tabs<T extends string>({ label, options, value, onChange, className }: { label: string; options: readonly { key: T; label: string }[]; value: T; onChange: (value: T) => void; className?: string }) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("no-scrollbar flex gap-3.5 overflow-x-auto text-sm shadow-[inset_0_-1px_var(--border)] sm:gap-6 sm:text-base", className)}
      onKeyDown={(e) => {
        const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
        if (!by) return
        e.preventDefault()
        const at = (options.findIndex((o) => o.key === value) + by + options.length) % options.length
        onChange(options[at].key)
        ;(e.currentTarget.children[at] as HTMLElement).focus()
      }}
    >
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="tab"
          aria-selected={value === o.key}
          tabIndex={value === o.key ? 0 : -1}
          onClick={() => onChange(o.key)}
          className="h-11 -outline-offset-2 border-b-2 border-transparent whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-selected:border-foreground aria-selected:text-foreground"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ---------- Fields ---------- */

/** A text box: no box around it, only a pen line underneath that turns white while you type. */
export function PenInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <span className="relative block">
      <input className={cn("peer h-12 w-full min-w-0 bg-transparent px-0.5 text-base outline-none placeholder:text-muted-foreground/60", className)} {...props} />
      <PenLine />
    </span>
  )
}

/** The title of a page or note while you write it. Grows to a second line, so a long title is never cut off. */
export function TitleInput({ value, onChange, onEnter, ...props }: Omit<ComponentProps<"textarea">, "value" | "onChange"> & { value: string; onChange: (value: string) => void; onEnter?: () => void }) {
  return (
    <textarea
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
      onKeyDown={(e) => {
        // A title is one line of words: Enter moves on instead of breaking it.
        if (e.key !== "Enter" || e.nativeEvent.isComposing) return
        e.preventDefault()
        onEnter?.()
      }}
      placeholder="Title"
      aria-label="Title"
      className="type-title field-sizing-content w-full resize-none bg-transparent outline-none placeholder:text-muted-foreground/60"
      {...props}
    />
  )
}

/** A text box with its name above it. `aside` sits at the name's right (e.g. "Forgot it?"). */
export function Field({ label, aside, ...props }: { label: string; aside?: ReactNode } & ComponentProps<"input">) {
  return (
    <label className="grid gap-0.5">
      <span className="flex justify-between text-sm text-muted-foreground">
        {label}
        {aside}
      </span>
      <PenInput {...props} />
    </label>
  )
}

/* ---------- Whole screens ---------- */

/** The screens outside the app (log in, sign up, a wrong address): the logo where the app has it, then the page. */
export function OpenScreen({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh pb-16">
      <header className="mx-auto flex h-16 w-full max-w-5xl items-center px-6">
        <Link href="/" aria-label="Second Brain" className="rounded-sm">
          <Logo />
        </Link>
      </header>
      <main className="px-6 pt-[max(2.5rem,8vh)]">{children}</main>
    </div>
  )
}

/** A screen with one thing on it, in the middle: Home, "Done!", "All done!". */
export function OneThing({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mx-auto flex min-h-[calc(100svh-13rem)] w-full max-w-md flex-col justify-center gap-3", className)} {...props} />
}

/**
 * Focus mode: the top bar and tabs hide (data-focus), and one line at the top holds the way out on the left
 * and at most one thing on the right. Reading, writing, cards and import all use it, so the X never moves.
 */
export function FocusScreen({ header, className, children }: { header: ReactNode; className?: string; children: ReactNode }) {
  return (
    // data-full: the app's frame drops its own width and padding.
    <div data-focus data-full className="mx-auto flex min-h-svh w-full max-w-read flex-col px-6 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      {/* Stays in view on a long page: the way out, and whether it's saved. */}
      <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-3 bg-background">{header}</header>
      {/* Not <main>: the app's frame already has one. */}
      <div className={cn("grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-8 pt-10", className)}>{children}</div>
    </div>
  )
}

/** How far along you are: a pen line, inked in as you go. No numbers. `at` goes from 0 to 1. */
export function InkLine({ at }: { at: number }) {
  return (
    <div className="relative h-3 flex-1" aria-hidden="true">
      {[false, true].map((ink) => (
        <svg
          key={String(ink)}
          viewBox="0 0 400 12"
          preserveAspectRatio="none"
          fill="none"
          className={cn("absolute inset-0 size-full transition-[clip-path] duration-500", ink ? "text-mark" : "text-border")}
          style={ink ? { clipPath: `inset(0 ${100 - at * 100}% 0 0)` } : undefined}
        >
          <path d="M2 7 C 90 3, 200 9, 300 5 S 380 7, 398 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      ))}
    </div>
  )
}
