"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { X } from "lucide-react"
import { motion } from "motion/react"
import { finishImportAction, importPagesAction, startImportAction } from "@/actions/import"
import { setOpen } from "@/components/pages/library-tree"
import { Press } from "@/components/press"
import { Outline } from "@/components/scribbles"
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
  const mainButton = "relative inline-flex h-12 items-center rounded-lg px-6 font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
  const quiet = "h-11 w-fit text-left text-muted-foreground transition-colors hover:text-foreground"

  return (
    <div data-focus className="mx-auto flex min-h-svh w-full max-w-[680px] flex-col px-6 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <header className="flex h-12 items-center">
        <button
          type="button"
          aria-label="Close"
          onClick={() => router.push("/library")}
          className="-ml-2.5 grid size-11 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="size-5" />
        </button>
      </header>

      <main className="grid content-start gap-8 pt-10" aria-live="polite">
        {state.step === "pick" && (
          <>
            <h1 className="text-[28px] leading-tight font-medium tracking-tight">Import</h1>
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
            <Press className="w-fit">
              <button type="button" onClick={() => input.current?.click()} className={mainButton}>
                <Outline strong />
                Pick a file
              </button>
            </Press>
            <div className="-mt-4 grid gap-3">
              <button type="button" aria-expanded={help} onClick={() => setHelp(!help)} className={quiet}>
                How do I get the .zip?
              </button>
              {help && (
                <ul className="grid gap-3 text-muted-foreground">
                  <li>Notion: ••• on a page → Export → Markdown & CSV. Turn on sub-pages.</li>
                  <li>Obsidian: zip your vault folder. On iPhone: hold it in Files → Compress.</li>
                </ul>
              )}
            </div>
          </>
        )}

        {state.step === "reading" && <h1 className="text-[28px] leading-tight font-medium tracking-tight">Opening the file…</h1>}

        {(state.step === "saving" || state.step === "stopped") && j && (
          <>
            <h1 className="text-[28px] leading-tight font-medium tracking-tight">
              {state.step === "saving" ? `Bringing in ${progress.toLocaleString()} of ${j.total.toLocaleString()}…` : `Stopped at ${progress.toLocaleString()} of ${j.total.toLocaleString()}`}
            </h1>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border" role="progressbar" aria-valuemin={0} aria-valuemax={j.total} aria-valuenow={progress}>
              <motion.div className="h-full rounded-full bg-foreground" initial={false} animate={{ width: `${(progress / j.total) * 100}%` }} />
            </div>
            {state.step === "stopped" && (
              <>
                <p className="-mt-2 text-muted-foreground">
                  {state.error} {progress > 0 && `The ${plural(progress, "page")} so far are in “${j.rootName}”.`}
                </p>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <Press>
                    <button type="button" onClick={send} className={mainButton}>
                      <Outline strong />
                      Try again
                    </button>
                  </Press>
                  <button type="button" onClick={openFolder} className={quiet}>
                    Open folder
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {state.step === "done" && j && (
          <>
            <h1 className="text-[28px] leading-tight font-medium tracking-tight text-balance">
              {plural(j.total, "page")} {j.total === 1 ? "is" : "are"} in &ldquo;{j.rootName}&rdquo;.
            </h1>
            {(j.skipped > 0 || j.over > 0) && (
              <p className="-mt-4 text-muted-foreground">
                {j.over > 0 && `Only the first ${j.total.toLocaleString()} came in. `}
                {j.skipped === 1 && "1 file that isn't a note stayed out."}
                {j.skipped > 1 && `${plural(j.skipped, "file")} that aren't notes stayed out, like pictures.`}
              </p>
            )}
            <Press className="w-fit">
              <button type="button" onClick={openFolder} className={mainButton}>
                <Outline strong />
                Open folder
              </button>
            </Press>
          </>
        )}
      </main>
    </div>
  )
}
