"use server"

import { z } from "zod"
import { isOwner } from "@/server/owner"
import { searchPages } from "@/server/pages"
import { notesNeedingEmbedding, saveEmbeddings, searchNotes } from "@/server/search"
import { requireOwner, requireUser } from "@/server/session"

/** One search result, ready to show: where it opens, and where it lives (shown quietly beside it). */
export type PaletteHit = { id: string; title: string; href: string; place: string; archived: boolean }

export async function searchAction(q: string, embedding: number[] | null): Promise<PaletteHit[]> {
  const user = await requireUser()
  const query = String(q).slice(0, 200)
  // Everyone but the owner searches their pages.
  if (!isOwner(user.id)) {
    const pages = await searchPages(user.id, query)
    return pages.map((p) => ({ id: p.id, title: p.title, href: `/p/${p.id}`, place: p.folderName ?? "", archived: false }))
  }
  const notes = await searchNotes(user.id, query, embedding)
  return notes.map((n) => ({ id: n.id, title: n.title, href: `/n/${n.id}`, place: `${n.sectionName} › ${n.topicName}`, archived: n.archived }))
}

export async function pendingEmbeddingsAction() {
  const user = await requireOwner()
  return notesNeedingEmbedding(user.id)
}

const embeddingsInput = z.array(z.object({ id: z.uuid(), embedding: z.array(z.number()).length(384) })).max(50)

export async function saveEmbeddingsAction(items: { id: string; embedding: number[] }[]) {
  const user = await requireOwner()
  await saveEmbeddings(user.id, embeddingsInput.parse(items))
}
