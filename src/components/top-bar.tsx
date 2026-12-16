"use client"

import Link from "next/link"
import { Archive, Search } from "lucide-react"
import { LogoMark } from "@/components/logo"
import { Arrow } from "@/components/scribbles"
import { Avatar, AvatarImage } from "@/components/ui/avatar"
import { SearchPalette, openSearch } from "@/components/search-palette"

interface Props {
  user: { name: string; email: string; image: string | null }
  due: number
}

export function TopBar({ user, due }: Props) {
  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  return (
    // Focus mode: hidden while a review runs or a note is edited (marked data-focus). Their X still leads back.
    <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md [body:has([data-focus])_&]:hidden">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Second Brain, home" className="-ml-1 mr-auto rounded-sm p-1">
          <LogoMark className="h-[22px] w-[71px]" />
        </Link>

        {/* The review count is a handwritten note. On phones it sits on Home under the date instead. */}
        {due > 0 && (
          <Link href="/review" className="mr-2 hidden items-center gap-2 rounded-md font-hand text-2xl leading-none hover:underline hover:underline-offset-4 sm:flex">
            <Arrow className="h-6 w-11" />
            {due} to review
          </Link>
        )}

        <Link href="/archive" aria-label="Archive" title="Archive" className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:text-foreground">
          <Archive className="size-5" />
        </Link>

        <button type="button" aria-label="Search (Ctrl K)" title="Search (Ctrl K)" onClick={openSearch} className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:text-foreground">
          <Search className="size-5" />
        </button>

        {/* No menu: everything personal (theme, log out) lives in Settings. */}
        <Link href="/settings" aria-label="Settings" className="grid size-10 place-items-center rounded-lg font-hand text-[26px] leading-none text-muted-foreground hover:text-foreground">
          {user.image ? (
            <Avatar className="size-7">
              <AvatarImage src={user.image} alt="" />
            </Avatar>
          ) : (
            initials.slice(0, 1)
          )}
        </Link>
      </div>
      <SearchPalette />
    </header>
  )
}
