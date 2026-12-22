"use client"

import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { Search } from "lucide-react"
import { toast } from "sonner"
import { IconButton, Spinner } from "@/components/kit"
import { LogoMark } from "@/components/logo"
import { TabBar } from "@/components/tab-bar"
import { useWarm } from "@/lib/use-warm"

// Search loads after the page is on screen (or when you reach for it), so no page waits for it.
const loadSearch = () => import("@/components/search-palette")
const SearchPalette = dynamic(() => loadSearch().then((m) => m.SearchPalette), { ssr: false })
const warmSearch = () => void loadSearch().catch(() => {})

/** Only the logo and search (plus the tabs on a laptop). Archive moved into Library, Settings into You. */
/** `simple`: everyone but the owner (search looks through pages). */
export function TopBar({ simple = false }: { simple?: boolean }) {
  const [open, setOpen] = useState(false)
  // Its code is here. Search is drawn only after that, so a dropped connection can't break the page around it.
  const [ready, setReady] = useState(false)
  const [loading, setLoading] = useState(false)
  useWarm(loadSearch)

  async function show() {
    setLoading(true)
    try {
      await loadSearch()
      setReady(true)
      setOpen(true)
    } catch {
      toast("Couldn't open search. Check your connection.")
    } finally {
      setLoading(false)
    }
  }

  const toggle = useRef({ open, show })
  useEffect(() => {
    toggle.current = { open, show }
  })

  // Ctrl/Cmd + K, or "/" when you aren't typing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        if (toggle.current.open) setOpen(false)
        else void toggle.current.show()
      }
      const el = e.target as HTMLElement | null
      const typing = el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || el?.isContentEditable
      if (e.key === "/" && !typing) {
        e.preventDefault()
        void toggle.current.show()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    // Focus mode: hidden while a review runs or a note is read or edited (marked data-focus). Their X still leads back.
    <header className="sticky top-0 z-30 bg-background [body:has([data-focus])_&]:hidden">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-3 px-6">
        <Link href="/" aria-label="Second Brain, home" className="-ml-1 mr-auto rounded-sm p-1">
          <LogoMark className="h-5 w-16 text-foreground/80" />
        </Link>
        <TabBar place="top" />
        <IconButton label="Search (Ctrl K)" title="Search (Ctrl K)" edge="end" onPointerEnter={warmSearch} onPointerDown={warmSearch} onFocus={warmSearch} onClick={show} aria-busy={loading}>
          {loading ? <Spinner className="size-5" /> : <Search />}
        </IconButton>
      </div>
      {ready && <SearchPalette simple={simple} open={open} onOpenChange={setOpen} />}
    </header>
  )
}
