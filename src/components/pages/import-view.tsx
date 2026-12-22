"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { X } from "lucide-react"
import { finishImportAction, importPagesAction, startImportAction } from "@/actions/import"
import { setOpen } from "@/components/pages/library-tree"
import { FocusScreen, IconButton, InkLine, PageTitle, PenButton, QuietButton } from "@/components/kit"
import type { ImportItem } from "@/lib/import/notes"

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`

type Sent = ImportItem & { id: string }

/** Batches small enough for one request (well under the 1 MB limit). Each page gets its id here, so sending a batch twice can't make copies. */
function toBatches(items: ImportItem[]) {
  const enc = new TextEncoder()
  const out: Sent[][] = []
  let cur: Sent[] = []
  let size = 0
  for (const page of items) {
    const item = { ...page, id: crypto.randomUUID() }
    const n = enc.encode(JSON.stringify(item)).length
    if (cur.length && (size + n > 500_000 || cur.length >= 200)) {
      out.push(cur)
      cur = []
      size = 0
    }
    cur.push(item)
    size += n
  }
  if (cur.length) out.push(cur)
  return out
}

/** What the screen shows about this import. */
type Info = { rootId: string; rootName: string; total: number; skipped: number; over: number }
/** Where sending is up to (not shown, so it lives in a ref). */
type Job = { rootId: string; batches: Sent[][]; next: number; done: number }
type Step = { step: "pick"; error?: string } | { step: "reading" } | { step: "saving" } | { step: "stopped"; error: string } | { step: "done" }

/** Import: pick a Notion or Obsidian .zip (or .md files). Everything lands in one new folder. */
export function ImportView() {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const job = useRef<Job | null>(null)
  const alive = useRef(true)
  const [state, setState] = useState<Step>({ step: "pick" })
  const [info, setInfo] = useState<Info | null>(null)
  const [progress, setProgress] = useState(0)
  const [help, setHelp] = useState(false)

  // Leaving stops after the batch on its way; everything brought in so far stays.
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  async function send() {
    const j = job.current!
    setState({ step: "saving" })
    while (j.next < j.batches.length) {
      if (!alive.current) return
      setProgress(j.done)
      let error: string | null = null
      try {
        const res = await importPagesAction(j.rootId, j.batches[j.next])
        if (!res.ok) error = res.error
      } catch {
        error = "The connection dropped."
      }
      if (error) return setState({ step: "stopped", error })
      j.done += j.batches[j.next].length
      j.next++
    }
    setProgress(j.done)
    await finishImportAction().catch(() => {})
    setState({ step: "done" })
  }

  async function pick(files: File[]) {
    if (!files.length) return
    setState({ step: "reading" })
    try {
      // Only loaded here, so the rest of the app stays light.
      const [{ collect }, { toPages }] = await Promise.all([import("@/lib/import/collect"), import("@/lib/import/notes")])
      const found = await collect(files)
      const { root, items, over } = toPages(found.notes, found.zipName)
      if (!items.length) return setState({ step: "pick", error: "No notes in this file. Pick a .zip from Notion or Obsidian, or .md files." })
      const res = await startImportAction(root)
      if (!res.ok) return setState({ step: "pick", error: res.error })
      job.current = { rootId: res.value.id, batches: toBatches(items), next: 0, done: 0 }
      setInfo({ rootId: res.value.id, rootName: res.value.name, total: items.length, skipped: found.skipped, over })
      setProgress(0)
      await send()
    } catch {
      setState({ step: "pick", error: "This file couldn't be opened. Pick a .zip or .md files." })
    }
  }

  function openFolder() {
    if (info) setOpen(info.rootId, true)
    router.push("/library")
  }

  const j = info

  return (
    <FocusScreen
      header={
        <IconButton label="Close" edge="start" href="/library">
          <X />
        </IconButton>
      }
    >
      <div className="grid gap-8" aria-live="polite">
        {state.step === "pick" && (
          <>
            <PageTitle>Import</PageTitle>
            <p className={state.error ? "-mt-4" : "-mt-4 text-muted-foreground"}>{state.error ?? "From Notion or Obsidian: a .zip, or .md files."}</p>
            <input
              ref={input}
              type="file"
              multiple
              hidden
              aria-label="Pick a file"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                e.target.value = ""
                pick(files)
              }}
            />
            <PenButton main className="w-fit" onClick={() => input.current?.click()}>
              Pick a file
            </PenButton>
            <div className="-mt-4 grid gap-3">
              <QuietButton aria-expanded={help} onClick={() => setHelp(!help)}>
                How do I get the .zip?
              </QuietButton>
              {help && (
                <ul className="grid gap-3 text-muted-foreground">
                  <li>Notion: ••• on a page → Export → Markdown & CSV. Turn on sub-pages.</li>
                  <li>Obsidian: zip your vault folder. On iPhone: hold it in Files → Compress.</li>
                </ul>
              )}
            </div>
          </>
        )}

        {state.step === "reading" && <PageTitle>Opening the file…</PageTitle>}

        {(state.step === "saving" || state.step === "stopped") && j && (
          <>
            <PageTitle>
              {state.step === "saving" ? `Bringing in ${progress.toLocaleString()} of ${j.total.toLocaleString()}…` : `Stopped at ${progress.toLocaleString()} of ${j.total.toLocaleString()}`}
            </PageTitle>
            <div className="flex" role="progressbar" aria-label="Pages brought in" aria-valuemin={0} aria-valuemax={j.total} aria-valuenow={progress}>
              <InkLine at={progress / j.total} />
            </div>
            {state.step === "stopped" && (
              <>
                <p className="-mt-2 text-muted-foreground">
                  {state.error} {progress > 0 && `The ${plural(progress, "page")} so far are in “${j.rootName}”.`}
                </p>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <PenButton main onClick={send}>
                    Try again
                  </PenButton>
                  <QuietButton onClick={openFolder}>Open folder</QuietButton>
                </div>
              </>
            )}
          </>
        )}

        {state.step === "done" && j && (
          <>
            <PageTitle>
              {plural(j.total, "page")} {j.total === 1 ? "is" : "are"} in &ldquo;{j.rootName}&rdquo;.
            </PageTitle>
            {(j.skipped > 0 || j.over > 0) && (
              <p className="-mt-4 text-muted-foreground">
                {j.over > 0 && `Only the first ${j.total.toLocaleString()} came in. `}
                {j.skipped === 1 && "1 file that isn't a note stayed out."}
                {j.skipped > 1 && `${plural(j.skipped, "file")} that aren't notes stayed out, like pictures.`}
              </p>
            )}
            <PenButton main className="w-fit" onClick={openFolder}>
              Open folder
            </PenButton>
          </>
        )}
      </div>
    </FocusScreen>
  )
}
