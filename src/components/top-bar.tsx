"use client"

import Link from "next/link"
import { Search } from "lucide-react"
import { LogoMark } from "@/components/logo"
import { SearchPalette, openSearch } from "@/components/search-palette"
import { TabBar } from "@/components/tab-bar"

/** Only the logo and search (plus the tabs on a laptop). Archive moved into Library, Settings into You. */
/** `simple`: everyone but the owner (search looks through pages). */
export function TopBar({ simple = false }: { simple?: boolean }) {
  return (
    // Focus mode: hidden while a review runs or a note is read or edited (marked data-focus). Their X still leads back.
    <header className="sticky top-0 z-30 bg-background [body:has([data-focus])_&]:hidden">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-3 px-6">
        <Link href="/" aria-label="Second Brain, home" className="-ml-1 mr-auto rounded-sm p-1">
          <LogoMark className="h-5 w-16 text-foreground/80" />
        </Link>
        <TabBar place="top" />
        <button
          type="button"
          aria-label="Search (Ctrl K)"
          title="Search (Ctrl K)"
          onClick={openSearch}
          className="-mr-2.5 grid size-11 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
        >
          <Search className="size-5" />
        </button>
      </div>
      <SearchPalette simple={simple} />
    </header>
  )
}
