"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import {
  createFolder,
  createPage,
  createWrittenPage,
  deleteFolder,
  deletePage,
  folderContents,
  getPage,
  moveFolder,
  movePage,
  PageError,
  renameFolder,
  savePage,
  type Saved,
} from "@/server/pages"
import { noZeros } from "@/lib/clean-text"
import { sharedPage } from "@/lib/shared"
import { withoutWords } from "@/server/safe-error"
import { getUser, requireUser, requireWriter } from "@/server/session"

const id = z.uuid()
const folderId = id.nullable()
const name = z.string().overwrite(noZeros).trim().min(1, "Give it a name.").max(80, "Keep it under 80 characters.")
const pageInput = z.object({
  title: z.string().overwrite(noZeros).trim().min(1).max(200),
  body: z.string().overwrite(noZeros).max(200_000, "This page is too long. Split it into two pages."),
})

export type PageResult = { ok: true; id: string } | { ok: false; error: string }

/** `refresh`: redraw the Library. Never while writing: a redraw would swap the writer out from under you. */
async function run(fn: () => Promise<{ id: string }>, refresh = true): Promise<PageResult> {
  try {
    const { id } = await fn()
    if (refresh) revalidatePath("/library")
    return { ok: true, id }
  } catch (e) {
    if (e instanceof PageError) return { ok: false, error: e.message }
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the page." }
    throw withoutWords(e)
  }
}

const versions = z.array(z.string().max(20)).max(50)

/** `why`: the page was deleted ("gone") or changed somewhere else ("changed"), so nothing was written over. */
export type SavePageResult = PageResult | { ok: false; error: string; why: "gone" | "changed" }

async function written(pageId: string, fn: () => Promise<Saved>): Promise<SavePageResult> {
  let why: Saved = "saved"
  const res = await run(async () => {
    why = await fn()
    return { id: pageId }
  }, false)
  if (!res.ok || why === "saved") return res
  return { ok: false, error: "This page changed somewhere else.", why }
}

/**
 * A new page's first save. `newId` is made in the browser, so a retry never makes a second page.
 * `writer`: whose screen it was written on. Someone else may have logged in from another tab: the page isn't theirs.
 */
export async function createPageAction(folder: string | null, input: { title: string; body: string }, newId: string, known: string[], writer: string): Promise<SavePageResult> {
  const user = await requireWriter()
  if (user.id !== writer) return { ok: false, error: "You're logged in as someone else now. Reload this page." }
  return written(newId, () => createWrittenPage(user.id, folderId.parse(folder), pageInput.parse(input), id.parse(newId), versions.parse(known)))
}

export async function savePageAction(pageId: string, input: { title: string; body: string }, known: string[]): Promise<SavePageResult> {
  const user = await requireWriter()
  return written(pageId, () => savePage(user.id, id.parse(pageId), pageInput.parse(input), versions.parse(known)))
}

/** The page as it is now, for a copy that has been open for a while. Null: it was deleted. */
export async function readPageAction(pageId: string) {
  const user = await requireWriter()
  const page = await getPage(user.id, id.parse(pageId))
  return page && { title: page.title, body: page.body }
}

export async function movePageAction(pageId: string, folder: string | null) {
  const user = await requireUser()
  return run(async () => {
    await movePage(user.id, id.parse(pageId), folderId.parse(folder))
    return { id: pageId }
  })
}

export async function deletePageAction(pageId: string) {
  const user = await requireUser()
  await deletePage(user.id, id.parse(pageId))
  revalidatePath("/library")
}

export async function createFolderAction(parent: string | null, raw: string) {
  const user = await requireUser()
  return run(() => createFolder(user.id, folderId.parse(parent), name.parse(raw)))
}

export async function renameFolderAction(folder: string, raw: string) {
  const user = await requireUser()
  return run(async () => {
    await renameFolder(user.id, id.parse(folder), name.parse(raw))
    return { id: folder }
  })
}

export async function moveFolderAction(folder: string, parent: string | null) {
  const user = await requireUser()
  return run(async () => {
    await moveFolder(user.id, id.parse(folder), folderId.parse(parent))
    return { id: folder }
  })
}

export async function folderContentsAction(folder: string) {
  const user = await requireUser()
  return folderContents(user.id, id.parse(folder))
}

export async function deleteFolderAction(folder: string) {
  const user = await requireUser()
  await deleteFolder(user.id, id.parse(folder))
  revalidatePath("/library")
}

const sharedInput = z.object({ title: z.string().max(50_000), text: z.string().max(50_000), url: z.string().max(5_000) })

/** Something shared from another app (Android's Share menu) becomes a new page in the Library. */
export async function saveSharedAction(input: { title: string; text: string; url: string }): Promise<PageResult | { ok: false; signedOut: true }> {
  const user = await getUser()
  if (!user) return { ok: false, signedOut: true }
  return run(() => createPage(user.id, null, pageInput.parse(sharedPage(sharedInput.parse(input)))))
}
