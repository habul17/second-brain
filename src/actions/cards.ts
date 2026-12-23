"use server"

import { z } from "zod"
import type { FoundCard } from "@/lib/card-lines"
import { noZeros } from "@/lib/clean-text"
import { addCard, answerCard, deleteCard, makeCards, restoreCard, undoAnswer, unmakeCards, updateCard, type PageCard } from "@/server/cards"
import { PageError } from "@/server/pages"
import { withoutWords } from "@/server/safe-error"
import { requireUser } from "@/server/session"

const id = z.uuid()
const cardInput = z.object({
  front: z.string().overwrite(noZeros).trim().min(1, "Write a question.").max(500, "Keep the question under 500 characters."),
  back: z.string().overwrite(noZeros).trim().min(1, "Write the answer.").max(2000, "Keep the answer under 2,000 characters."),
})

export type CardResult = { ok: true; card: PageCard } | { ok: false; error: string }

async function run(fn: () => Promise<PageCard>): Promise<CardResult> {
  try {
    return { ok: true, card: await fn() }
  } catch (e) {
    if (e instanceof PageError) return { ok: false, error: e.message }
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the card." }
    throw withoutWords(e)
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

/** Returns the deleted card, so Undo can bring it back as it was. */
export async function deleteCardAction(cardId: string) {
  const user = await requireUser()
  return deleteCard(user.id, id.parse(cardId))
}

const count = z.number().int().min(0)
const snapshot = z.object({
  id,
  pageId: id,
  front: z.string().min(1).max(500),
  back: z.string().min(1).max(2000),
  due: z.coerce.date(),
  stability: z.number().min(0),
  difficulty: z.number().min(0),
  elapsedDays: count,
  scheduledDays: count,
  learningSteps: count,
  reps: count,
  lapses: count,
  state: z.number().int().min(0).max(3),
  lastReview: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
})

export async function restoreCardAction(card: z.input<typeof snapshot>) {
  const user = await requireUser()
  return run(() => restoreCard(user.id, snapshot.parse(card)))
}

export async function answerCardAction(cardId: string, rating: number, durationMs: number | null) {
  const user = await requireUser()
  const grade = z.union([z.literal(1), z.literal(2), z.literal(3)]).parse(rating)
  // Up to 10 minutes per card counts as time spent; longer means the phone was put down.
  const ms = durationMs == null ? null : Math.max(0, Math.min(Math.round(durationMs), 10 * 60 * 1000))
  return answerCard(user.id, id.parse(cardId), grade, ms)
}

const before = snapshot.pick({
  due: true,
  stability: true,
  difficulty: true,
  elapsedDays: true,
  scheduledDays: true,
  learningSteps: true,
  reps: true,
  lapses: true,
  state: true,
  lastReview: true,
})

/** Takes back the last answer in a review. Returns false if it can't (too old, or answered again since). */
export async function undoAnswerAction(reviewId: string, schedule: z.input<typeof before>) {
  const user = await requireUser()
  try {
    await undoAnswer(user.id, id.parse(reviewId), before.parse(schedule))
    return true
  } catch (e) {
    if (e instanceof PageError || e instanceof z.ZodError) return false
    throw withoutWords(e)
  }
}

const keys = z.array(z.string().max(300)).max(50)

export type MadeResult = { ok: true; made: PageCard[]; keys: string[]; found: FoundCard[] } | { ok: false; error: string }

/** Adds the cards picked from the page's lines; `shown` is every card the picker showed. */
export async function makeCardsAction(pageId: string, input: { shown: string[]; picked: string[] }): Promise<MadeResult> {
  const user = await requireUser()
  try {
    return { ok: true, ...(await makeCards(user.id, id.parse(pageId), z.object({ shown: keys, picked: keys }).parse(input))) }
  } catch (e) {
    if (e instanceof PageError) return { ok: false, error: e.message }
    throw withoutWords(e)
  }
}

export async function unmakeCardsAction(pageId: string, input: { cardIds: string[]; keys: string[] }) {
  const user = await requireUser()
  try {
    const found = await unmakeCards(user.id, id.parse(pageId), z.object({ cardIds: z.array(id).max(50), keys }).parse(input))
    return { ok: true as const, found }
  } catch (e) {
    if (e instanceof PageError) return { ok: false as const, error: e.message }
    throw withoutWords(e)
  }
}
