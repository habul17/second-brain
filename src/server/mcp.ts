import "server-only"
import { revalidatePath } from "next/cache"
import { createMcpHandler } from "mcp-handler"
import { z } from "zod"
import { noteChanges, noteInput } from "@/lib/note-input"
import { archiveNotes, createNote, findNoteByTitle, getNote, moveNote, NoteError, toInput, unarchiveNotes, updateNote } from "@/server/notes"
import { searchNotes } from "@/server/search"
import { countDue, findSectionByName, listSections } from "@/server/sections"
import { listDue, recordReview } from "@/server/review"
import { getSettings } from "@/server/settings"
import { logStudyBlock } from "@/server/study"
import { activity, dueSummary, weakSpots } from "@/server/stats"
import { findOrCreateTopic, outline } from "@/server/topics"

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
const noteUrl = (id: string) => `${APP_URL}/n/${id}`

/** Read by Claude when it connects: how to write notes that work for interview prep. */
const INSTRUCTIONS = `Second Brain holds what the user learns, and uses spaced repetition so they can explain it in a FAANG interview.

When to save
- Save a note only after the user says they fully understand the idea. If unsure, ask first.
- Call search_notes first. If the idea already has a note, use update_note instead of making a duplicate.
- One idea per note. The title names the idea in a few words, e.g. "How JWT auth works".

Where it goes
- Call list_sections. Put the note in the right section (e.g. Dev, DSA, AI).
- Topics can have one level of subtopics, written "React › Hooks". Reuse an existing topic or subtopic when it fits; otherwise name a new short one (it is created for you).

gist (every note): the main idea in at most 3 lines, each on its own line, each at most 8 words. How it works, not the interview words. For a problem: the problem in one line. A note opens straight on understand (a problem first shows its two ways: pattern, time and space); code and sayIt open from two icons at the top. So the first lines of understand must give the core idea. Keep it short: the user has ADHD.

The 5 steps (fill all of them)
1. understand (Markdown): everything needed to fully get it after one read. Plain words first, then an analogy, steps, a table or a \`\`\`mermaid diagram where they help, and a small example. Link related notes with [[Exact note title]].
2. animate: 3 to 8 frames that play one after another, so the idea happens step by step: a request moving between browser and server, or a DSA problem's pointers or table changing on an example. Each frame is a small Mermaid flowchart or sequence diagram of the whole picture so far (the last frame plus one new part), with short labels and no styles, and one plain caption sentence.
3. code: snippets worth typing out, each with one short line note per important part. Group lines that belong together, with exactly one empty line between groups and none inside a group. The same goes for code in understand, starterCode and solution.
4. sayIt (Markdown): the answer to say out loud in an interview, short like a real FAANG answer: 2 sentences for a concept or pattern ("X is ..., and we use it because ..." then one example or the complexity); for a problem, the 5 short lines (clarify, example, brute force, better way, "Should I code it?"). Wrap the words interviewers listen for in **bold**.
   keyPoints: 3 to 7 short, specific points the spoken answer must hit. Reviews grade the user's answer against them.
5. questions: 3 or 4 questions on the idea, each from a different angle, with answers.
   followUps: 2 to 4 follow-ups an interviewer would ask next ("Why not X?", "What if...?", "How does it scale?"), with answers.

DSA
- kind "pattern" for a technique (e.g. Sliding Window). Fill signals: phrases in a problem that point to it.
- kind "problem" for a problem. Fill: statement (full text, examples, constraints), difficulty, link, patterns (titles of pattern notes; create a missing pattern note too), sayIt as the 5 short lines (clarify, example, brute force, better way, "Should I code it?").
- recall (every problem): what its 2-minute review card asks the user to say out loud. summary (one line + one example), brute and better (pattern, time, space; brute null if only one way), clue (what in the problem points to the better pattern), watchOut (the user's own past mistakes, short lines), keyLines (the 2-6 C++ lines that matter).
- The user codes in C++. starterCode and solution start with #include <bits/stdc++.h> and using namespace std, then class Solution.
- harness: a C++ int main() that is appended after the user's code. It reads ONE test case with cin, calls Solution, and prints the result with cout exactly as in expected. Use only cin/cout (no scanf, printf or exit) and no global state: main runs once per test in the same program. testCases: 3 to 6, including edge cases; input is exactly what main reads.
- timeLimitMin: minutes to solve it in an interview (easy 15, medium 25, hard 40).

Live reviews
- Call list_due to see what is due. Ask one note at a time, interview style, and correct the user until their answer is complete.
- Then call record_review with an honest rating from their answer: 1 forgot, 2 shaky (needed corrections), 3 nailed it. Add short feedback on what they missed.

Style
- Plain, simple English. Short sentences. The user has ADHD: one idea per line, no walls of text.
- After saving, give the user the note's link.`

type Ctx = { http?: { authInfo?: { extra?: Record<string, unknown> } } }

function userOf(ctx: Ctx) {
  const id = ctx.http?.authInfo?.extra?.userId
  if (typeof id !== "string") throw new Error("Not signed in. Add your Second Brain key to the connection.")
  return id
}

const json = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] })
const fail = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true })

async function resolveNote(userId: string, ref: string) {
  const id = z.uuid().safeParse(ref).success ? ref : await findNoteByTitle(userId, ref)
  return id ? getNote(userId, id) : null
}

async function sectionOrError(userId: string, name: string) {
  const section = await findSectionByName(userId, name)
  if (section) return { section }
  const names = (await listSections(userId)).map((s) => s.name)
  return { error: `No section called "${name}". Sections: ${names.join(", ")}. Ask the user which one, or ask them to add it on the site.` }
}

function refresh() {
  revalidatePath("/", "layout")
}

export const mcpHandler = createMcpHandler(
  (server) => {
    server.registerTool(
      "list_sections",
      {
        title: "List sections and topics",
        description: "Every section with its topics and how many notes each has. Use it to pick where a new note goes.",
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true },
      },
      async (_args, ctx) => json(await outline(userOf(ctx))),
    )

    server.registerTool(
      "search_notes",
      {
        title: "Search notes",
        description: "Find notes by words in any part of them (typos are fine). Use before creating a note to avoid duplicates.",
        inputSchema: z.object({ query: z.string().min(1).describe("Words to look for") }),
        annotations: { readOnlyHint: true },
      },
      async ({ query }, ctx) => {
        const hits = await searchNotes(userOf(ctx), query, null, 10)
        return json(hits.map((h) => ({ title: h.title, kind: h.kind, section: h.sectionName, topic: h.topicName, ...(h.archived && { archived: true }), url: noteUrl(h.id) })))
      },
    )

    server.registerTool(
      "get_note",
      {
        title: "Read a note",
        description: "The full note (every step), where it lives, and how well the user remembers it.",
        inputSchema: z.object({ note: z.string().min(1).describe("The note's exact title (or id)") }),
        annotations: { readOnlyHint: true },
      },
      async ({ note }, ctx) => {
        const full = await resolveNote(userOf(ctx), note)
        if (!full) return fail(`No note called "${note}". Try search_notes.`)
        return json({
          ...toInput(full),
          section: full.section.name,
          topic: full.topic.name,
          url: noteUrl(full.note.id),
          archived: !!full.note.archivedAt,
          review: full.card && { due: full.card.due, reviews: full.card.reps, forgotten: full.card.lapses },
          linkedFrom: full.backlinks.map((b) => b.title),
          problemsUsingThisPattern: full.problems.map((p) => p.title),
        })
      },
    )

    server.registerTool(
      "create_note",
      {
        title: "Save a new note",
        description:
          "Save a new note to the user's Second Brain. Only after the user says they fully understand the idea. The topic is created if it doesn't exist. The note comes up for review tomorrow.",
        inputSchema: noteInput.extend({
          section: z.string().min(1).describe("Section name, e.g. Dev, DSA, AI (see list_sections)"),
          topic: z.string().min(1).max(160).describe('Topic inside the section, e.g. "React" or a subtopic "React › Hooks". Reuse an existing one when it fits.'),
        }),
      },
      async ({ section: sectionName, topic: topicName, ...input }, ctx) => {
        const userId = userOf(ctx)
        const found = await sectionOrError(userId, sectionName)
        if (found.error) return fail(found.error)
        const topic = await findOrCreateTopic(userId, found.section!.id, topicName)
        try {
          const saved = await createNote(userId, topic.id, input)
          refresh()
          return json({
            saved: saved.title,
            url: noteUrl(saved.id),
            ...(saved.missingPatterns.length && {
              note: `No pattern note yet for: ${saved.missingPatterns.join(", ")}. Create it (kind "pattern") and the link appears.`,
            }),
          })
        } catch (e) {
          if (e instanceof NoteError) return fail(e.message)
          throw e
        }
      },
    )

    server.registerTool(
      "update_note",
      {
        title: "Change a note",
        description:
          "Change parts of an existing note. Send only the fields that change; a list you send replaces the old list. Can also move it to another section/topic.",
        inputSchema: z.object({
          note: z.string().min(1).describe("The note's exact title (or id)"),
          changes: noteChanges.describe("Only the fields to change. To rename, send a new title."),
          section: z.string().optional().describe("Move to this section (with topic)"),
          topic: z.string().max(160).optional().describe('Move to this topic or subtopic, e.g. "React › Hooks" (created if missing)'),
        }),
      },
      async ({ note, changes, section: sectionName, topic: topicName }, ctx) => {
        const userId = userOf(ctx)
        const full = await resolveNote(userId, note)
        if (!full) return fail(`No note called "${note}". Try search_notes.`)
        const next = noteInput.safeParse({ ...toInput(full), ...changes })
        if (!next.success) return fail(next.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "))
        try {
          const saved = await updateNote(userId, full.note.id, next.data)
          if (topicName) {
            const found = await sectionOrError(userId, sectionName ?? full.section.name)
            if (found.error) return fail(found.error)
            const topic = await findOrCreateTopic(userId, found.section!.id, topicName)
            await moveNote(userId, full.note.id, topic.id)
          }
          refresh()
          return json({ saved: saved.title, url: noteUrl(saved.id) })
        } catch (e) {
          if (e instanceof NoteError) return fail(e.message)
          throw e
        }
      },
    )

    server.registerTool(
      "archive_note",
      {
        title: "Archive a note",
        description:
          "Archive a note when the user asks: it leaves the lists and never comes up for review, but stays readable and searchable. With archive false, bring it back; its reviews then start fresh, like a new note.",
        inputSchema: z.object({
          note: z.string().min(1).describe("The note's exact title (or id)"),
          archive: z.boolean().default(true).describe("true = archive; false = bring it back"),
        }),
      },
      async ({ note, archive }, ctx) => {
        const userId = userOf(ctx)
        const full = await resolveNote(userId, note)
        if (!full) return fail(`No note called "${note}". Try search_notes.`)
        const changed = archive ? await archiveNotes(userId, [full.note.id]) : await unarchiveNotes(userId, [full.note.id], { fresh: true })
        if (!changed.length) return json({ note: full.note.title, unchanged: archive ? "It was already archived." : "It wasn't archived." })
        refresh()
        return json({ [archive ? "archived" : "broughtBack"]: full.note.title, url: noteUrl(full.note.id) })
      },
    )

    server.registerTool(
      "get_weak_spots",
      {
        title: "Weak spots",
        description: "Notes the user keeps forgetting. Use it to suggest what to re-teach or practice.",
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true },
      },
      async (_args, ctx) => {
        const rows = await weakSpots(userOf(ctx), 15)
        return json(rows.map((r) => ({ title: r.title, section: r.sectionName, topic: r.topicName, why: r.reason, url: noteUrl(r.id) })))
      },
    )

    server.registerTool(
      "get_review_stats",
      {
        title: "Review stats",
        description: "How many notes are due, the review streak, and today's progress.",
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true },
      },
      async (_args, ctx) => {
        const userId = userOf(ctx)
        const settings = await getSettings(userId)
        const [due, stats, total] = await Promise.all([dueSummary(userId), activity(userId, settings.timezone, 7), countDue(userId)])
        return json({ dueNow: due.due, dueTomorrow: due.tomorrow, streakDays: stats.streak, reviewedToday: stats.reviewedToday, dueTotal: total })
      },
    )

    server.registerTool(
      "list_due",
      {
        title: "Notes due for review",
        description: "Every note due now (or within the next few days), oldest first, with how often it was reviewed and forgotten. Use it to run a live review with the user.",
        inputSchema: z.object({
          withinDays: z.number().int().min(0).max(30).default(0).describe("0 = due now; 1 = also what comes due by this time tomorrow"),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ withinDays }, ctx) => {
        const rows = await listDue(userOf(ctx), new Date(Date.now() + withinDays * 24 * 60 * 60 * 1000))
        return json(rows.map((r) => ({ title: r.title, kind: r.kind, section: r.sectionName, topic: r.topicName, due: r.due, reviews: r.reps, forgotten: r.lapses, url: noteUrl(r.id) })))
      },
    )

    server.registerTool(
      "record_review",
      {
        title: "Record a review",
        description:
          "Log one review done live with the user and reschedule the note with FSRS, exactly like a review in the app. Rate honestly from the user's final answer: 1 = forgot (needed the answer), 2 = shaky (got there with corrections), 3 = nailed it (10/10 without help).",
        inputSchema: z.object({
          note: z.string().min(1).describe("The note's exact title (or id)"),
          rating: z.union([z.literal(1), z.literal(2), z.literal(3)]).describe("1 forgot, 2 shaky, 3 nailed it"),
          score: z.number().min(0).max(1).describe("Share of the note's key points the user said in their best answer (0-1)"),
          tries: z.number().int().min(1).max(100).default(1).describe("How many attempts it took to reach the final answer"),
          feedback: z.string().max(1500).describe("What the user missed or got wrong, and what they said well"),
          prompt: z.string().max(400).default("").describe("The question that was asked"),
        }),
      },
      async ({ note, rating, score, tries, feedback, prompt }, ctx) => {
        const userId = userOf(ctx)
        const full = await resolveNote(userId, note)
        if (!full) return fail(`No note called "${note}". Try search_notes.`)
        if (!full.card) return fail("This note has no review card.")
        const text = [prompt && `Q: ${prompt}`, `Live review with Claude, ${tries} ${tries === 1 ? "try" : "tries"}.`, feedback].filter(Boolean).join("\n").slice(0, 2000)
        const { due } = await recordReview(userId, {
          noteId: full.note.id,
          rating,
          mode: "daily",
          prompt: text,
          score,
          durationMs: 0,
          patternCorrect: null,
          testsPassed: null,
          testsTotal: null,
        })
        refresh()
        return json({ recorded: full.note.title, rating, nextReview: due, url: noteUrl(full.note.id) })
      },
    )

    server.registerTool(
      "log_study_block",
      {
        title: "Log a study block",
        description:
          "Log time the user spent learning outside reviews (e.g. a 25-minute study round). It is added to \"Learned today\" on the home page. Call it when a round ends.",
        inputSchema: z.object({
          subject: z.string().min(1).max(200).describe("What was studied, e.g. \"DSA: sum of digits\""),
          startedAt: z.iso.datetime({ offset: true }).describe("When the block started (ISO 8601 with offset)"),
          endedAt: z.iso.datetime({ offset: true }).describe("When the block ended (ISO 8601 with offset)"),
        }),
      },
      async ({ subject, startedAt, endedAt }, ctx) => {
        const result = await logStudyBlock(userOf(ctx), subject, new Date(startedAt), new Date(endedAt))
        if (result.error) return fail(result.error)
        refresh()
        return json(result)
      },
    )
  },
  { serverInfo: { name: "second-brain", version: "1.0.0" }, instructions: INSTRUCTIONS },
)
