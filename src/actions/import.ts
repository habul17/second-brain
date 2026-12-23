"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { noZeros } from "@/lib/clean-text"
import { importPages, startImport } from "@/server/import"
import { isOwner } from "@/server/owner"
import { PageError } from "@/server/pages"
import { withoutWords } from "@/server/safe-error"
import { requireUser } from "@/server/session"

const folderName = z.string().overwrite(noZeros).trim().min(1).max(80)
const batch = z
  .array(
    z.object({
      id: z.uuid(),
      path: z.array(folderName).max(30),
      title: z.string().overwrite(noZeros).trim().min(1).max(200),
      body: z.string().overwrite(noZeros).max(100_000),
    }),
  )
  .min(1)
  .max(300)

export type ImportResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** Import is for the simple app only: the owner's notes live elsewhere. */
async function importer() {
  const user = await requireUser()
  if (isOwner(user.id)) throw new PageError("Import isn't here for this account.")
  return user
}

async function run<T>(fn: () => Promise<T>): Promise<ImportResult<T>> {
  try {
    return { ok: true, value: await fn() }
  } catch (e) {
    if (e instanceof PageError) return { ok: false, error: e.message }
    if (e instanceof z.ZodError) return { ok: false, error: "Some pages couldn't be read." }
    throw withoutWords(e)
  }
}

export async function startImportAction(name: string) {
  return run(async () => {
    const user = await importer()
    return startImport(user.id, folderName.parse(name))
  })
}

export async function importPagesAction(rootId: string, items: unknown) {
  return run(async () => {
    const user = await importer()
    await importPages(user.id, z.uuid().parse(rootId), batch.parse(items))
    return null
  })
}

/** Redraws the Library once the import is done. */
export async function finishImportAction() {
  await requireUser()
  revalidatePath("/library")
}
