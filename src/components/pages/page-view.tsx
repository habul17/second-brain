"use client"

import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { Pencil, X } from "lucide-react"
import { toast } from "sonner"
import { createPageAction, readPageAction, savePageAction } from "@/actions/pages"
import { Info } from "@/components/info"
import { ErrorText, FocusScreen, IconButton, PageTitle, QuietButton, Spinner, TitleInput } from "@/components/kit"
import { Markdown } from "@/components/markdown"
import { PageMenu } from "@/components/pages/page-menu"
import { useUserId } from "@/components/user-id"
import { plain } from "@/lib/card-lines"
import { dropDraft, keepDraft, newPageDrafts, readDraft, type PageDraft } from "@/lib/page-drafts"
import { versionOf } from "@/lib/page-version"
import { rememberPage } from "@/lib/recent-pages"
import { useWarm } from "@/lib/use-warm"
import type { LibraryFolder } from "@/server/pages"

// The writer is heavy, and most visits only read: it loads after the page is on screen, or when you reach for Edit (a new page brings it along).
// The import is written out twice on purpose: Next only finds it inside dynamic().
const loadEditor = () => import("@/components/editor/rich-editor")
const RichEditor = dynamic(() => import("@/components/editor/rich-editor").then((m) => m.RichEditor), { loading: () => <div className="min-h-[50svh]" /> })

/** A to-do line: "- [ ] …" or "- [x] …" (also numbered, or inside a quote). Group 2 is the box's letter. */
const TASK_LINE = /^(\s*(?:>\s*)*(?:[-+*]|\d+[.)])\s+\[)([ xX])(?=\])/

/** Cut to size, never in the middle of an emoji. */
const cut = (text: string, max: number) => text.slice(0, max).replace(/[\uD800-\uDBFF]$/, "").trim()

/** No title typed: the page is named after its first line (without Markdown marks). */
function titleOf(title: string, body: string) {
  const typed = title.trim()
  if (typed) return cut(typed, 200)
  for (const line of body.split("\n")) {
    if (/^\s*(```|\|)/.test(line)) continue
    const words = plain(line.slice(0, 500).replace(/^\s*(#{1,6}\s+|[-*+]\s+(\[[ xX]\]\s+)?|\d+\.\s+|>\s*)/, ""))
    if (words) return cut(words, 80)
  }
  // Only a table or code so far: still a page worth keeping.
  return body.replace(/&nbsp;/g, "").trim() ? "Untitled" : ""
}

/** `crypto.randomUUID` only exists on a secure address (not when testing on a phone over plain http). */
const makeId = () =>
  crypto.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16))

/** Adds a version to the ones seen or sent from here. The first one is what the server had, so it always stays. */
const withVersion = (known: string[], page: { title: string; body: string }) => [...new Set([...known.slice(0, 1), ...[...known.slice(1), versionOf(page)].slice(-49)])]

/** Saves of one page run one after another, also when it was closed and opened again before the last one was done. */
const queues = new Map<string, Promise<unknown>>()

/** No answer in time counts as failed, so nothing ever waits forever. */
const inTime = <T,>(answer: Promise<T>, ms = 15_000) => Promise.race([answer, new Promise<never>((_, fail) => setTimeout(fail, ms))])

/** A new page from last time whose save never got an answer: it becomes a page of its own in the Library. */
async function sendLeftover(userId: string, d: PageDraft & { id: string }) {
  const data = { title: titleOf(d.title, d.body), body: d.body }
  if (!data.title) return dropDraft(userId, d.id)
  const folderId = d.fresh?.folderId ?? null
  let res = await createPageAction(folderId, data, d.id, d.known, userId)
  // It did arrive, and was changed somewhere else since.
  if (!res.ok && "why" in res) res = await createPageAction(folderId, { ...data, title: `${data.title.slice(0, 190).trim()} (copy)` }, makeId(), [], userId)
  if (!res.ok) return
  dropDraft(userId, d.id, data)
  toast("Saved a page from last time.")
}

interface Props {
  /** Null: a new page. It opens ready to write, and is saved the first time you type. */
  page: { id: string; title: string; body: string } | null
  /** Where a new page goes. Null: the top of the Library. */
  folderId: string | null
  linkMap: Record<string, string>
  /** Your page titles, for the [[ link menu while writing. */
  titles?: string[]
  /** How many cards the page has (0 for a new page). */
  cards?: number
  /** Every folder, for Move (a saved page only). */
  folders?: LibraryFolder[]
  /** Where X goes: the Library, or the review the page was opened from. */
  closeTo?: string
}

/**
 * What this tab saved last, per page. The Back button can show a page as it was when it was first opened:
 * if this tab has saved something newer since, that's what opens.
 */
const lastSaved = new Map<string, { title: string; body: string; older: Set<string> }>()

/** `opened`: the page as this screen got it. That's what the Back button shows again. */
function noteSaved(id: string, now: { title: string; body: string }, opened: Props["page"]) {
  const mine = lastSaved.get(id)
  const before = mine ?? (opened?.id === id ? opened : null)
  const older = mine?.older ?? new Set<string>()
  if (before) older.add(versionOf(before))
  older.delete(versionOf(now))
  lastSaved.set(id, { title: now.title, body: now.body, older })
}

function newest(page: Props["page"]) {
  if (!page) return { title: "", body: "" }
  const mine = lastSaved.get(page.id)
  return mine?.older.has(versionOf(page)) ? { title: mine.title, body: mine.body } : { title: page.title, body: page.body }
}

/** A page: opens to read; ✎ switches to writing. Saves itself a moment after you stop typing. Focus mode (no tabs). */
export function PageView({ page, folderId, linkMap, titles = [], cards: cardCount = 0, folders, closeTo = "/library" }: Props) {
  const router = useRouter()
  const userId = useUserId()
  const [editing, setEditing] = useState(!page)
  const [start] = useState(() => newest(page))
  const [title, setTitle] = useState(start.title)
  const [body, setBody] = useState(start.body)
  const [cards, setCards] = useState(cardCount)
  // Goes up when the words are replaced from outside the writer, to start it again with them.
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // Edit was tapped and the writer is still on its way (only the first time on this device).
  const [opening, setOpening] = useState(false)
  useWarm(loadEditor, !editing)
  // The saved page's id, for its cards link (a new page gets one when you tap Done).
  const [readId, setReadId] = useState(page?.id ?? null)

  const pageId = useRef(page?.id ?? null)
  const latest = useRef({ title, body })
  const saved = useRef(JSON.stringify({ title, body }))
  // The versions of this page seen or sent from here. The server refuses to write over any other one.
  const known = useRef(page ? [versionOf({ title, body })] : [])
  const dirty = useRef(false)
  // Counts every change, so an answer that was on its way can't replace newer words.
  const edits = useRef(0)
  // Only to-dos were ticked since the last save: nothing typed that could be lost.
  const onlyTicks = useRef(false)
  // Deleted: nothing saves any more.
  const gone = useRef(false)
  // On screen. After that, saves still finish, but they no longer touch the address.
  const alive = useRef(true)
  // Left with X or Done (the next page loads fresh), not with the Back button.
  const closing = useRef(false)
  const wrote = useRef(false)
  // Made here, so a save whose answer got lost can't make a second page. One for a new page, one for a copy.
  const newId = useRef("")
  const copyId = useRef("")

  /** The page's id, or the one a new page will get. */
  function myId() {
    return pageId.current ?? (newId.current ||= makeId())
  }

  function change(next: { title?: string; body?: string }, tick = false) {
    onlyTicks.current = tick && (onlyTicks.current || !dirty.current)
    latest.current = { ...latest.current, ...next }
    dirty.current = true
    edits.current++
    if (next.title !== undefined) setTitle(next.title)
    if (next.body !== undefined) setBody(next.body)
  }

  /** Shows the page as it is on the server (it was changed somewhere else, and nothing here is unsaved). */
  function adopt(now: { title: string; body: string }) {
    latest.current = now
    saved.current = JSON.stringify(now)
    known.current = [versionOf(now)]
    dirty.current = false
    dropDraft(userId, myId())
    setTitle(now.title)
    setBody(now.body)
    // The writer keeps its own copy of the words: start it again with the new ones.
    setVersion((v) => v + 1)
  }

  /** Gets the newest version, unless you've written something here. No connection: keeps what's shown. */
  async function pull() {
    const id = pageId.current
    if (!id || dirty.current || gone.current) return
    const at = edits.current
    const now = await inTime(readPageAction(id)).catch(() => null)
    if (!now || dirty.current || at !== edits.current || id !== pageId.current) return
    if (JSON.stringify(now) !== saved.current) adopt(now)
  }

  /** Keeps unsaved words on this device. False: it has no room for them. */
  function keepWords() {
    // Closed: they were kept then, and the page may be open again by now with newer words.
    if (!dirty.current || gone.current || !alive.current) return true
    // Their own version goes along: a save that's still on its way may arrive after this screen is gone.
    known.current = withVersion(known.current, { title: titleOf(latest.current.title, latest.current.body) || "Untitled", body: latest.current.body })
    return keepDraft(userId, myId(), { ...latest.current, known: known.current, ...(!pageId.current && { fresh: { folderId } }) })
  }

  async function saveNow(): Promise<boolean> {
    if (gone.current) return true
    const id = myId()
    const data = { title: titleOf(latest.current.title, latest.current.body), body: latest.current.body }
    if (!data.title) {
      // An empty new page has nothing to save yet. A saved page emptied out keeps a name.
      if (!pageId.current) {
        dirty.current = false
        dropDraft(userId, id)
        return true
      }
      data.title = "Untitled"
    }
    const json = JSON.stringify(data)
    if (json === saved.current) {
      dirty.current = false
      dropDraft(userId, id)
      return true
    }
    const from = pageId.current
    const typed = !onlyTicks.current
    // Remembered before sending: if only the reply gets lost, the next save still knows this version is ours.
    known.current = withVersion(known.current, data)
    try {
      let res = await inTime(from ? savePageAction(from, data, known.current) : createPageAction(folderId, data, id, known.current, userId))
      if (!res.ok && "why" in res) {
        const changed = res.why === "changed"
        if (from && changed && !typed && !dirtyWith(data)) {
          // Only a to-do was ticked on an old copy: show the newest page instead.
          const now = await inTime(readPageAction(from))
          if (now) {
            adopt(now)
            toast("This page changed somewhere else. Here's the newest one.")
            return true
          }
        }
        // Your words are never thrown away: they become their own page, and the other version stays as it is.
        if (changed) data.title = `${data.title.slice(0, 190).trim()} (copy)`
        known.current = withVersion(known.current, data)
        copyId.current ||= makeId()
        res = await inTime(createPageAction(folderId, data, copyId.current, known.current, userId))
        // Saved, or that copy was changed too: the next one is a new page again.
        if (res.ok || "why" in res) copyId.current = ""
        if (res.ok) {
          toast(changed ? "This page also changed somewhere else, so yours is saved as a copy." : "This page was deleted somewhere else, so yours is saved as a new page.")
          latest.current = { ...latest.current, title: data.title }
          setTitle(data.title)
          setCards(0)
        }
      }
      if (!res.ok) {
        setError(res.error)
        return false
      }
      setError(null)
      wrote.current = true
      saved.current = JSON.stringify(data)
      // Opened again since? Then that screen may have newer words on this device: only these are dropped.
      const only = alive.current ? undefined : data
      if (res.id !== from) {
        if (id !== res.id) dropDraft(userId, id, only)
        pageId.current = res.id
        if (from) setReadId(res.id)
        // The address becomes the page's own, without reloading the writer.
        if (alive.current) window.history.replaceState(null, "", `/p/${res.id}`)
      }
      known.current = [versionOf(data)]
      noteSaved(res.id, data, page)
      if (dirtyWith(data)) keepWords()
      else {
        dirty.current = false
        onlyTicks.current = false
        dropDraft(userId, res.id, only)
      }
      return true
    } catch {
      // It may have arrived all the same, so the next save is always sent (even if these words are taken out again).
      saved.current = ""
      const kept = keepWords()
      setError(navigator.onLine ? "Not saved yet. Check your connection." : kept ? "No internet. Your words are kept on this device." : "No internet. Keep this page open until it's back.")
      return false
    }
  }

  /** Whether something was typed after `data` was sent. */
  function dirtyWith(data: { title: string; body: string }) {
    return latest.current.body !== data.body || (titleOf(latest.current.title, latest.current.body) || "Untitled") !== data.title
  }

  function save() {
    const id = myId()
    const next = (queues.get(id) ?? Promise.resolve()).then(saveNow)
    const end: Promise<unknown> = next
      .catch(() => {})
      .then(() => {
        if (queues.get(id) === end) queues.delete(id)
      })
    queues.set(id, end)
    return next
  }

  /** For X and Done: they wait 6 seconds at most. A save that's still on its way goes on. */
  function saveNowOrSay() {
    return inTime(save(), 6_000).catch(() => {
      setError("Not saved yet. Check your connection.")
      return false
    })
  }

  // Saves a moment after you stop typing. Until then the words are kept on this device.
  useEffect(() => {
    if (!dirty.current) return
    const keep = setTimeout(keepWords, 300)
    const timer = setTimeout(() => void save(), 1200)
    return () => {
      clearTimeout(keep)
      clearTimeout(timer)
    }
    // save() reads the latest text through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body])

  useEffect(() => {
    alive.current = true
    // The Back button can bring back the empty "New page" screen under a saved page's address: load that page instead.
    if (!page && /^\/p\/[0-9a-f-]{36}$/i.test(window.location.pathname)) return window.location.reload()
    if (page) {
      const draft = readDraft(userId, page.id)
      const arrived = draft?.body === latest.current.body && (titleOf(draft.title, draft.body) || "Untitled") === latest.current.title
      if (arrived) dropDraft(userId, page.id)
      else if (draft && (draft.title.trim() || draft.body.trim())) {
        // Words from last time that never reached the server: back on screen, and saved now.
        // Only the versions they were written on count: if the page changed since, they become a copy and nothing is written over.
        known.current = draft.known
        // Browser storage only exists after mount, so this can't be initial state.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        change({ title: draft.title, body: draft.body })
        setVersion((v) => v + 1)
        toast("Brought back words that weren't saved.")
      }
      // What this tab saved last is shown (see `newest`), but another device may have changed the page back.
      else if (start.title !== page.title || start.body !== page.body) void pull()
    } else for (const d of newPageDrafts(userId)) if (!queues.has(d.id)) void sendLeftover(userId, d).catch(() => {})

    // Leaving the app (or the tab) saves right away; coming back gets the newest version.
    const onVisible = () => {
      if (document.visibilityState === "visible") return void pull()
      keepWords()
      if (dirty.current) void save()
    }
    const onOnline = () => {
      if (dirty.current) void save()
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault()
    }
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("online", onOnline)
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => {
      keepWords()
      alive.current = false
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("online", onOnline)
      window.removeEventListener("beforeunload", onBeforeUnload)
      // The Back button: the last words are saved too, then the screen behind (the Library) is redrawn with them.
      if (!dirty.current && (closing.current || !wrote.current)) return
      void save().then((ok) => {
        // Not under a page that's being written by now: drawing the screen again would close a new page's writer.
        if (ok && wrote.current && !document.querySelector(".page-writer")) router.refresh()
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The empty search box lists the last pages opened on this phone.
  const recentTitle = titleOf(title, body) || "Untitled"
  useEffect(() => {
    if (readId) rememberPage(userId, readId, recentTitle)
  }, [userId, readId, recentTitle])

  /** Ticks or unticks the to-do on this line of the page (1 = the first line), and saves right away. */
  function toggleTask(line: number) {
    const lines = latest.current.body.split("\n")
    const m = TASK_LINE.exec(lines[line - 1] ?? "")
    if (!m) return
    lines[line - 1] = m[1] + (m[2] === " " ? "x" : " ") + lines[line - 1].slice(m[0].length)
    change({ body: lines.join("\n") }, true)
    void save()
  }

  /** The page stays readable until the writer is here, so a slow connection never shows an empty screen. */
  async function edit() {
    setOpening(true)
    try {
      // The newest words too, if they come quickly: this copy may have been open for a while.
      await Promise.all([loadEditor(), Promise.race([pull(), new Promise((r) => setTimeout(r, 1500))])])
      setEditing(true)
    } catch {
      toast("Couldn't open the writer. Check your connection.")
    } finally {
      setOpening(false)
    }
  }

  /** X never throws words away: what can't be saved now is kept on this device, and comes back when the page is opened again. */
  async function close() {
    if (!(await saveNowOrSay())) {
      const kept = keepWords()
      // Without internet no other screen can load, so the page stays, and saves itself once the internet is back.
      if (!navigator.onLine) return
      if (!kept) return setError("Not saved, and this device has no room to keep it. Try again.")
      toast("Couldn't save. Your words are kept on this device.")
      dirty.current = false
    }
    closing.current = true
    router.push(closeTo)
  }

  async function done() {
    if (!(await saveNowOrSay())) return
    // A new page left empty isn't kept.
    if (!pageId.current) return router.push("/library")
    // From now on the title stays put, even if the first line changes.
    const named = titleOf(latest.current.title, latest.current.body) || "Untitled"
    latest.current = { ...latest.current, title: named }
    setTitle(named)
    setReadId(pageId.current)
    setEditing(false)
    window.scrollTo({ top: 0 })
  }

  const shownTitle = titleOf(title, body) || "Untitled"

  return (
    <FocusScreen
      className={editing ? "gap-6" : undefined}
      header={
        <>
          <IconButton label="Close" edge="start" onClick={close}>
            <X />
          </IconButton>
          <ErrorText className="min-w-0 flex-1 text-center text-balance max-sm:text-xs">{error}</ErrorText>
          {editing ? (
            <div className="flex items-center gap-2">
              <Info about="writing" className="my-0">
                <p>Type / for a heading, list or table.</p>
                <p>Type [[ to link a page.</p>
              </Info>
              <QuietButton strong onClick={done}>
                Done
              </QuietButton>
            </div>
          ) : (
            <IconButton label="Edit" edge="end" onClick={edit} onPointerEnter={() => void loadEditor().catch(() => {})} onPointerDown={() => void loadEditor().catch(() => {})} aria-busy={opening}>
              {opening ? <Spinner className="size-5" /> : <Pencil />}
            </IconButton>
          )}
        </>
      }
    >
      {editing ? (
        <>
          <TitleInput
            autoFocus={!page}
            value={title}
            onChange={(title) => change({ title })}
            onEnter={() => document.querySelector<HTMLElement>(".page-writer .tiptap")?.focus()}
            maxLength={200}
          />
          <RichEditor
            key={version}
            bare
            value={body}
            onChange={(md) => change({ body: md })}
            placeholder="Start writing…"
            aria-label="Page"
            pageTitles={titles}
            className="page-writer min-h-[50svh]"
          />
          {/* A saved page only: a new one gets them after its first Done. */}
          {readId && folders && (
            <PageMenu
              pageId={readId}
              title={shownTitle}
              folderId={folderId}
              folders={folders}
              cards={cards}
              beforeDelete={async () => {
                gone.current = true
                await queues.get(myId())
              }}
              onKept={() => {
                gone.current = false
                if (dirty.current) void save()
              }}
              onDeleted={() => {
                closing.current = true
                dirty.current = false
                dropDraft(userId, readId)
              }}
            />
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
            <PageTitle>{shownTitle}</PageTitle>
            {/* Cards live under the title: one quiet line, the cards open on their own screen. */}
            {readId && (
              <QuietButton href={cards ? `/p/${readId}/cards` : `/p/${readId}/cards?add`}>{cards ? `Cards · ${cards}` : "Add a card"}</QuietButton>
            )}
          </div>
          {body.trim() ? (
            // pre-line: a line right under another stays on its own line, as in the editor and in Obsidian.
            <Markdown linkMap={linkMap} pageLinks math onToggleTask={toggleTask} className="note-page [&_p]:whitespace-pre-line">
              {body}
            </Markdown>
          ) : (
            <QuietButton onClick={edit}>Start writing</QuietButton>
          )}
        </>
      )}
    </FocusScreen>
  )
}
