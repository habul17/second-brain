"use client"

import Link from "next/link"
import { useState } from "react"
import { usePathname } from "next/navigation"
import { BookOpen, House, UserRound } from "lucide-react"
import { cn } from "cn"

const TABS = [
  { label: "Home", href: "/", icon: House, match: (p: string) => p === "/" },
  { label: "Library", href: "/library", icon: BookOpen, match: (p: string) => /^\/(library|s|archive|n|p)(\/|$)/.test(p) },
  { label: "You", href: "/you", icon: UserRound, match: (p: string) => /^\/(you|settings)(\/|$)/.test(p) },
]

/**
 * Home, Library, You. On a phone: a plain bar pinned to the bottom (the open tab is white).
 * On a laptop the same three sit in the top bar. Hidden in focus mode (a review, a note being read or edited).
 */
export function TabBar({ place }: { place: "bottom" | "top" }) {
  const path = usePathname()
  // The tab you tapped lights up at once, before its page arrives. Cleared when the page changes.
  const [tapped, setTapped] = useState<string | null>(null)
  const [shownPath, setShownPath] = useState(path)
  if (shownPath !== path) {
    setShownPath(path)
    setTapped(null)
  }
  return (
    <nav
      aria-label="Main"
      className={cn(
        "[body:has([data-focus])_&]:hidden",
        place === "bottom"
          ? "fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 bg-background pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden"
          : "hidden items-center gap-1 sm:flex",
      )}
    >
      {TABS.map(({ label, href, icon: Icon, match }) => (
        <Link
          key={href}
          href={href}
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) setTapped(href)
          }}
          aria-current={(tapped ? tapped === href : match(path)) ? "page" : undefined}
          className={cn(
            "text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground",
            place === "bottom" ? "flex min-h-14 flex-col items-center justify-center gap-1 text-xs" : "flex h-10 items-center gap-2 rounded-lg px-3 text-[0.95rem]",
          )}
        >
          <Icon className="size-5" />
          {label}
        </Link>
      ))}
    </nav>
  )
}
