"use client"

import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { Pencil, X } from "lucide-react"
import { toast } from "sonner"
import { createPageAction, savePageAction } from "@/actions/pages"
import { Info } from "@/components/info"
import { ErrorText, FocusScreen, IconButton, PageTitle, QuietButton, Spinner, TitleInput } from "@/components/kit"
import { Markdown } from "@/components/markdown"
import { PageMenu } from "@/components/pages/page-menu"
import { useUserId } from "@/components/user-id"
import { rememberPage } from "@/lib/recent-pages"
import { useWarm } from "@/lib/use-warm"
import type { LibraryFolder } from "@/server/pages"

// The writer is heavy, and most visits only read: it loads after the page is on screen, or when you reach for Edit (a new page brings it along).
// The import is written out twice on purpose: Next only finds it inside dynamic().
const loadEditor = () => import("@/components/editor/rich-editor")
const RichEditor = dynamic(() => import("@/components/editor/rich-editor").then((m) => m.RichEditor), { loading: () => <div className="min-h-[50svh]" /> })

/** A to-do line: "- [ ] …" or "- [x] …" (also numbered, or inside a quote). Group 2 is the box's letter. */
const TASK_LINE = /^(\s*(?:>\s*)*(?:[-+*]|\d+[.)])\s+\[)([ xX])(?=\])/

/** No title typed: the page is named after its first line (without Markdown marks). */
function titleOf(title: string, body: string) {
  const typed = title.trim()
  if (typed) return typed.slice(0, 200)
  const first = body
    .split("\n")
    .map((l) =>
      l
        .replace(/^\s*(#{1,6}\s+|[-*+]\s+(\[[ x]\]\s+)?|\d+\.\s+|>\s*)/, "")
        .replace(/[*_`~]/g, "")
        .replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_, t: string, label?: string) => label ?? t)
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .trim(),
    )
    .find((l) => l && !l.startsWith("```") && !l.startsWith("|"))
  return (first ?? "").slice(0, 80)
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
}

/** A page: opens to read; ✎ switches to writing. Saves itself a moment after you stop typing. Focus mode (no tabs). */
export function PageView({ page, folderId, linkMap, titles = [], cards = 0, folders }: Props) {
  const router = useRouter()
  const [editing, setEditing] = useState(!page)
  const [title, setTitle] = useState(page?.title ?? "")
  const [body, setBody] = useState(page?.body ?? "")
  const [error, setError] = useState<string | null>(null)
  // Edit was tapped and the writer is still on its way (only the first time on this device).
  const [opening, setOpening] = useState(false)
  useWarm(loadEditor, !editing)
  // The saved page's id, for its cards link (a new page gets one when you tap Done).
  const [readId, setReadId] = useState(page?.id ?? null)

  const pageId = useRef(page?.id ?? null)
  const latest = useRef({ title, body })
  const saved = useRef(JSON.stringify({ title: page?.title ?? "", body: page?.body ?? "" }))
  const dirty = useRef(false)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  // Deleted: nothing saves any more.
  const gone = useRef(false)

  function change(next: { title?: string; body?: string }) {
    latest.current = { ...latest.current, ...next }
    dirty.current = true
    if (next.title !== undefined) setTitle(next.title)
    if (next.body !== undefined) setBody(next.body)
  }

  async function saveNow(): Promise<boolean> {
    if (gone.current) return true
    const data = { title: titleOf(latest.current.title, latest.current.body), body: latest.current.body }
    if (!data.title) {
      // An empty new page has nothing to save yet. A saved page emptied out keeps a name.
      if (!pageId.current) return true
      data.title = "Untitled"
    }
    const json = JSON.stringify(data)
    if (json === saved.current) {
      dirty.current = false
      return true
    }
    try {
      const res = pageId.current ? await savePageAction(pageId.current, data) : await createPageAction(folderId, data)
      if (!res.ok) {
        setError(res.error)
        return false
      }
      setError(null)
      saved.current = json
      if (!pageId.current) {
        pageId.current = res.id
        // The address becomes the page's own, without reloading the writer.
        window.history.replaceState(null, "", `/p/${res.id}`)
      }
      if (latest.current.body === data.body && (titleOf(latest.current.title, latest.current.body) || "Untitled") === data.title) dirty.current = false
      return true
    } catch {
      setError("Couldn't save. Check your connection.")
      return false
    }
  }

  function save() {
    const next = queue.current.then(saveNow)
    queue.current = next.catch(() => {})
    return next
  }

  // Saves a moment after you stop typing.
  useEffect(() => {
    if (!dirty.current) return
    const timer = setTimeout(() => void save(), 1200)
    return () => clearTimeout(timer)
    // save() reads the latest text through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body])

  // The empty search box lists the last pages opened on this phone.
  const userId = useUserId()
  const recentTitle = titleOf(title, body) || "Untitled"
  useEffect(() => {
    if (readId) rememberPage(userId, readId, recentTitle)
  }, [userId, readId, recentTitle])

  // Leaving the app (or the tab) saves right away; closing with unsaved words asks first.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && dirty.current) void save()
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault()
    }
    document.addEventListener("visibilitychange", onHide)
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => {
      document.removeEventListener("visibilitychange", onHide)
      window.removeEventListener("beforeunload", onBeforeUnload)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Ticks or unticks the to-do on this line of the page (1 = the first line), and saves right away. */
  function toggleTask(line: number) {
    const lines = latest.current.body.split("\n")
    const m = TASK_LINE.exec(lines[line - 1] ?? "")
    if (!m) return
    lines[line - 1] = m[1] + (m[2] === " " ? "x" : " ") + lines[line - 1].slice(m[0].length)
    change({ body: lines.join("\n") })
    void save()
  }

  /** The page stays readable until the writer is here, so a slow connection never shows an empty screen. */
  async function edit() {
    setOpening(true)
    try {
      await loadEditor()
      setEditing(true)
    } catch {
      toast("Couldn't open the writer. Check your connection.")
    } finally {
      setOpening(false)
    }
  }

  async function close() {
    if (!(await save())) return
    router.push("/library")
  }

  async function done() {
    if (!(await save())) return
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
          <ErrorText className="min-w-0 flex-1 truncate text-center">{error}</ErrorText>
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
                dirty.current = false
                await queue.current
              }}
            />
          )}
        </>
      ) : (
        <>
          <div className="grid gap-1">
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
