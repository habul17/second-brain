import type { ReactNode } from "react"
import { cn } from "cn"

/** One settings line: the name on the left, its value or control on the right. Lines get a hairline between them. */
export const rowClass = "flex min-h-[54px] w-full min-w-0 items-center gap-3 py-2 text-left [&+&]:border-t"

// A quiet picker in a row: grey value and a chevron, no box.
export const quietTrigger =
  "h-auto! w-auto gap-1.5 border-0 bg-transparent! px-0 py-1 text-base text-muted-foreground shadow-none hover:text-foreground focus-visible:ring-0 dark:bg-transparent!"

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <h2 className="text-lg font-medium">{title}</h2>
      {/* No box: the heading and the space between groups keep them apart; rows line up with the page title. */}
      <div className="grid grid-cols-[minmax(0,1fr)] py-1.5">
        {children}
      </div>
    </section>
  )
}

export function Row({ label, sub, quiet, onClick, children }: { label: string; sub?: ReactNode; quiet?: boolean; onClick?: () => void; children?: ReactNode }) {
  const body = (
    <>
      {/* min-w-min: the label never shrinks away; a long value (an email) is cut short instead.
          The label stays on one line and is never cut: a cut-off label (truncate) let a long email squeeze it to nothing. */}
      <span className="grid min-w-min flex-1 gap-0.5">
        <span className={cn("whitespace-nowrap", quiet ? "text-muted-foreground" : "font-semibold")}>{label}</span>
        {sub && <span className="text-sm text-muted-foreground">{sub}</span>}
      </span>
      {children}
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(rowClass, "transition-colors hover:text-foreground")}>
      {body}
    </button>
  ) : (
    <div className={rowClass}>{body}</div>
  )
}

/** The value shown on the right of a row. */
export function Value({ children }: { children: ReactNode }) {
  return <span className="min-w-0 truncate text-muted-foreground">{children}</span>
}
