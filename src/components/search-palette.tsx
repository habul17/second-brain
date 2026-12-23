"use client"

import { Fragment, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Command as CommandPrimitive } from "cmdk"
import { Search } from "lucide-react"
import { searchAction, type PaletteHit } from "@/actions/search"
import { embedQuery, onEmbedderStatus, warmUp, type EmbedderStatus } from "@/lib/embedder"
import { recentPages } from "@/lib/recent-pages"
import { useUserId } from "@/components/user-id"
import { GroupLabel } from "@/components/kit"
import { Command, CommandDialog, CommandList } from "@/components/ui/command"

const SHORTCUTS = [
  { label: "Home", href: "/" },
  { label: "Library", href: "/library" },
  { label: "You", href: "/you" },
  { label: "Archive", href: "/archive" },
  { label: "Start today's review", href: "/review" },
  { label: "New note", href: "/new" },
  { label: "Mock interview", href: "/library?open=mock" },
  { label: "Weak spots", href: "/library?open=weak" },
  { label: "Settings", href: "/settings" },
]

// Everyone but the owner: only what their app has.
const SIMPLE_SHORTCUTS = [
  { label: "Home", href: "/" },
  { label: "Library", href: "/library" },
  { label: "You", href: "/you" },
  { label: "New page", href: "/new" },
  { label: "Settings", href: "/settings" },
]

const item = "flex min-h-11 cursor-default items-center gap-3 rounded-lg px-4 py-2 outline-none select-none data-selected:bg-accent"

/** The title with every typed word in bold. */
function Marked({ text, query }: { text: string; query: string }) {
  const words = query.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  if (!words.length) return text
  const parts = text.split(new RegExp(`(${words.join("|")})`, "gi"))
  return parts.map((p, i) => (i % 2 ? <b key={i} className="font-medium">{p}</b> : <Fragment key={i}>{p}</Fragment>))
}

/** `simple`: everyone but the owner. Searches pages by their words (no meaning model to download). */
export function SearchPalette({ simple = false, open, onOpenChange }: { simple?: boolean; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter()
  const userId = useUserId()
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<PaletteHit[]>([])
  const [searching, setSearching] = useState(false)
  const [failed, setFailed] = useState(false)
  const [model, setModel] = useState<EmbedderStatus>("idle")
  const latest = useRef(0)
  // Enter pressed before the results for these words came: opens the first one when they do.
  const enter = useRef(false)

  // While typing, shortcuts whose name matches stay one Enter away ("mock", "new", "settings").
  const q = query.trim().toLowerCase()
  const shortcuts = simple ? SIMPLE_SHORTCUTS : SHORTCUTS
  // Empty box: the simple app shows nothing (the tab bar already has these); the full app lists them.
  const actions = q ? shortcuts.filter((s) => s.label.toLowerCase().split(/\s+/).some((w) => w.startsWith(q))) : simple ? [] : shortcuts

  function go(href?: string) {
    enter.current = false
    if (!href) return
    onOpenChange(false)
    setQuery("")
    router.push(href)
  }

  const goRef = useRef(go)
  const actionsRef = useRef(actions)
  useEffect(() => {
    goRef.current = go
    actionsRef.current = actions
  })

  useEffect(() => onEmbedderStatus(setModel), [])

  // Opening search is the moment to load the meaning model (in a worker, never blocking).
  useEffect(() => {
    if (open && !simple) void warmUp()
  }, [open, simple])

  useEffect(() => {
    const typed = query.trim()
    if (!typed) return
    const ticket = ++latest.current
    const timer = setTimeout(async () => {
      const embedding = simple ? null : await embedQuery(typed)
      const result = await searchAction(typed, embedding).catch(() => null)
      if (ticket === latest.current) {
        setHits(result ?? [])
        setFailed(!result)
        setSearching(false)
        if (enter.current) goRef.current(result?.[0]?.href ?? actionsRef.current[0]?.href)
      }
    }, 140)
    return () => clearTimeout(timer)
  }, [query, model, simple])

  const notes = q ? hits : []
  // Empty box in the simple app: the last 3 pages opened on this phone (read only once the box is open).
  const recent = open && simple && !q ? recentPages(userId) : []

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search"
      description="Search everything you learned"
      className="top-3 sm:top-16 sm:max-w-xl"
    >
      <Command shouldFilter={false} className="relative px-1.5 pb-2">
        <div className="flex items-center gap-3 border-b px-4.5 py-3.5">
          <Search className="size-5 shrink-0 text-muted-foreground" />
          <CommandPrimitive.Input
            placeholder={simple ? "Search your pages" : "Search your notes"}
            value={query}
            onValueChange={(v) => {
              setQuery(v)
              setSearching(true)
              enter.current = false
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !q || !searching || e.nativeEvent.isComposing) return
              e.preventDefault()
              enter.current = true
            }}
            className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted-foreground"
          />
          <kbd className="hidden rounded-sm border px-1.5 font-mono text-xs text-muted-foreground sm:block">Esc</kbd>
        </div>
        <CommandList className="max-h-[min(60svh,26rem)] px-1.5 py-1.5">
          {notes.map((hit) => (
            <CommandPrimitive.Item key={hit.id} value={hit.id} onSelect={() => go(hit.href)} className={item}>
              <span className="grid min-w-0 flex-1 gap-0.5 sm:flex sm:items-center sm:gap-3">
                <span className="min-w-0 truncate sm:flex-1">
                  <Marked text={hit.title} query={q} />
                </span>
                <span className="truncate text-sm text-muted-foreground sm:max-w-[45%] sm:shrink-0">
                  {hit.archived && <span className="mr-2 rounded-md border px-1.5 py-px text-xs">Archived</span>}
                  {hit.place}
                </span>
              </span>
            </CommandPrimitive.Item>
          ))}
          {q && !searching && !notes.length && (
            <p className="px-4 py-6 text-center text-muted-foreground">
              {/* Only the full app searches by meaning; pages are searched by their words. */}
              {failed ? "Can't search right now. Check your connection." : simple ? "Nothing found. Try other words." : "Nothing found. Try other words, or describe the idea."}
            </p>
          )}
          {recent.length > 0 && (
            <CommandPrimitive.Group heading={<GroupLabel className="px-4 pt-3 pb-1">Recent</GroupLabel>}>
              {recent.map((p) => (
                <CommandPrimitive.Item key={p.id} value={p.id} onSelect={() => go(`/p/${p.id}`)} className={item}>
                  <span className="min-w-0 truncate">{p.title}</span>
                </CommandPrimitive.Item>
              ))}
            </CommandPrimitive.Group>
          )}
          {actions.length > 0 && (
            <CommandPrimitive.Group heading={<GroupLabel className="px-4 pt-3 pb-1">Go to</GroupLabel>}>
              {actions.map((s) => (
                <CommandPrimitive.Item key={s.href} value={s.href} onSelect={() => go(s.href)} className={item}>
                  {s.label}
                </CommandPrimitive.Item>
              ))}
            </CommandPrimitive.Group>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
