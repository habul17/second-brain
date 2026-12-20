"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import {
  createFolder,
  createPage,
  deleteFolder,
  deletePage,
  folderContents,
  moveFolder,
  movePage,
  PageError,
  renameFolder,
  updatePage,
} from "@/server/pages"
import { sharedPage } from "@/lib/shared"
import { getUser, requireUser } from "@/server/session"

const id = z.uuid()
const folderId = id.nullable()
const name = z.string().trim().min(1, "Give it a name.").max(80, "Keep it under 80 characters.")
const pageInput = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().max(200_000, "This page is too long. Split it into two pages."),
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
    throw e
  }
}

/** A new page's first save. */
export async function createPageAction(folder: string | null, input: { title: string; body: string }) {
  const user = await requireUser()
  return run(() => createPage(user.id, folderId.parse(folder), pageInput.parse(input)), false)
}

export async function savePageAction(pageId: string, input: { title: string; body: string }) {
  const user = await requireUser()
  return run(() => updatePage(user.id, id.parse(pageId), pageInput.parse(input)), false)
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
