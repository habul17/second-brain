"use server"

import { z } from "zod"
import { addCard, answerCard, deleteCard, updateCard, type PageCard } from "@/server/cards"
import { PageError } from "@/server/pages"
import { requireUser } from "@/server/session"

const id = z.uuid()
const cardInput = z.object({
  front: z.string().trim().min(1, "Write a question.").max(500, "Keep the question under 500 characters."),
  back: z.string().trim().min(1, "Write the answer.").max(2000, "Keep the answer under 2,000 characters."),
})

export type CardResult = { ok: true; card: PageCard } | { ok: false; error: string }

async function run(fn: () => Promise<PageCard>): Promise<CardResult> {
  try {
    return { ok: true, card: await fn() }
  } catch (e) {
    if (e instanceof PageError) return { ok: false, error: e.message }
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the card." }
    throw e
  }
}

// No redraw here: the cards screen keeps its own list, so typing the next card is never interrupted.

export async function addCardAction(pageId: string, input: { front: string; back: string }) {
  const user = await requireUser()
  return run(() => addCard(user.id, id.parse(pageId), cardInput.parse(input)))
}

export async function updateCardAction(cardId: string, input: { front: string; back: string }) {
  const user = await requireUser()
  return run(() => updateCard(user.id, id.parse(cardId), cardInput.parse(input)))
}

export async function deleteCardAction(cardId: string) {
  const user = await requireUser()
  await deleteCard(user.id, id.parse(cardId))
}

export async function answerCardAction(cardId: string, rating: number, durationMs: number | null) {
  const user = await requireUser()
  const grade = z.union([z.literal(1), z.literal(2), z.literal(3)]).parse(rating)
  // Up to 10 minutes per card counts as time spent; longer means the phone was put down.
  const ms = durationMs == null ? null : Math.max(0, Math.min(Math.round(durationMs), 10 * 60 * 1000))
  await answerCard(user.id, id.parse(cardId), grade, ms)
}
