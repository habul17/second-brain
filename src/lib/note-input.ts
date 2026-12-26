import { z } from "zod"

const qa = z.object({
  q: z.string().trim().min(1).describe("The question"),
  a: z.string().trim().min(1).describe("The answer (Markdown)"),
})

const way = z.object({
  pattern: z.string().trim().min(1).describe('The pattern, in the words the user would say: "Nested loops", "Hashing", "Two Pointers", "Sliding Window"…'),
  time: z.string().trim().min(1).describe('Big-O time, e.g. "O(n^2)", "O(n)", "O(n log n)".'),
  space: z.string().trim().min(1).describe('Big-O extra space, e.g. "O(1)", "O(n)".'),
})

/** Every note field, with no defaults: what Claude may send when changing a note. */
export const noteFields = {
  kind: z
    .enum(["concept", "pattern", "problem"])
    .describe('"concept" for normal notes. DSA only: "pattern" (e.g. Sliding Window) or "problem" (e.g. Two Sum).'),
  title: z.string().trim().min(1).max(160),
  gist: z
    .string()
    .trim()
    .max(400)
    .describe(
      "The main idea: at most 3 lines, one per line (newline between), each at most 8 words, no Markdown headings. How it works, not the interview words. For a problem: the problem in one line. E.g. \"Look at the middle of a sorted array.\\nDrop the half that can't hold it.\\nO(log n) time.\"",
    ),
  understand: z
    .string()
    .describe(
      "Step 1. Markdown. Everything needed to fully understand the idea after one read: plain explanation, analogy, step-by-step, tables, ```mermaid diagrams, examples. Link other notes with [[Note title]].",
    ),
  animate: z
    .array(
      z.object({
        diagram: z
          .string()
          .trim()
          .min(1)
          .describe("A small Mermaid flowchart or sequence diagram of the whole picture so far: the last frame's diagram plus what this frame adds. Short labels, no colours or styles."),
        caption: z.string().trim().min(1).describe("One plain sentence on what happens in this frame."),
      }),
    )
    .max(10)
    .describe("Step 2. 3 to 8 frames that play one after another, so the idea happens step by step, e.g. a request moving between services, or a DSA example traced one move at a time."),
  code: z
    .array(
      z.object({
        file: z.string().trim().min(1).describe('File name or label, e.g. "auth.ts" or "solution.cpp"'),
        code: z.string().min(1).describe("Group lines that belong together, with exactly one empty line between groups and none inside a group."),
        notes: z.array(z.string()).default([]).describe("One short line per important part of the code"),
      }),
    )
    .describe("Step 2. Code snippets."),
  sayIt: z
    .string()
    .describe(
      "Step 3. Markdown. The answer to say out loud in an interview, short like a real FAANG answer: 2 sentences for a concept or pattern; for a DSA problem the 5 short lines: clarify, example, brute force, better way, \"Should I code it?\". Wrap the words interviewers listen for in **bold**.",
    ),
  keyPoints: z
    .array(z.string().trim().min(1))
    .describe("Short phrases the spoken answer must hit (3–7). Used to grade reviews, so keep each one specific."),
  questions: z
    .array(qa)
    .describe("Step 4. 3–4 different questions on the same idea, each from a different angle."),
  followUps: z.array(qa).describe('Interviewer follow-ups: "Why?", "What if…?", "Can you do it in O(1) space?"'),
  signals: z
    .array(z.string().trim().min(1))
    .describe('DSA pattern only: signs in a problem that point to this pattern, e.g. "longest contiguous subarray".'),
  statement: z.string().describe("DSA problem only: the problem text in Markdown, with examples and constraints."),
  difficulty: z.enum(["easy", "medium", "hard"]).nullable(),
  link: z.string().trim().nullable().describe("DSA problem only: LeetCode (or other) URL."),
  patterns: z.array(z.string()).describe("DSA problem only: titles of the pattern notes it uses."),
  starterCode: z.string().describe("DSA problem only: C++ starting point (class Solution with the empty method)."),
  solution: z.string().describe("DSA problem only: the full C++ solution (class Solution …). Group lines that belong together, with exactly one empty line between groups and none inside a group."),
  harness: z
    .string()
    .describe(
      "DSA problem only: C++ `int main()` appended after the user's code. It reads ONE test case with cin, calls Solution, and prints the result with cout exactly like `expected`. Only cin/cout (no scanf, printf or exit): main runs once per test in one program. Include needed headers at the top of the user's code, not here.",
    ),
  testCases: z
    .array(z.object({ input: z.string(), expected: z.string() }))
    .describe("DSA problem only: stdin input and exact expected stdout for each test (3–6 tests incl. edge cases)."),
  timeLimitMin: z.number().int().min(1).max(120).nullable().describe("DSA problem only: minutes to solve it in practice."),
  recall: z
    .object({
      summary: z.string().trim().min(1).describe('The problem in one line, with one example. E.g. "Return the indexes of two numbers that add up to target. [2,7,11,15], 9 → [0,1]"'),
      brute: way.nullable().describe("The brute force. Null when an interviewer expects only one way (format B)."),
      better: way.describe("The better (optimal) way."),
      clue: z.string().trim().min(1).describe('What in the problem points to the better pattern, e.g. "find two numbers that add up to target → Hashing".'),
      watchOut: z.array(z.string().trim().min(1)).max(5).describe("The user's own past mistakes on this problem, one short line each (an Important-to-know point). Empty if none."),
      keyLines: z.string().describe("The 2 to 6 C++ lines that matter most (the core of the better way), not the whole solution."),
    })
    .nullable()
    .describe("DSA problem only: what the 2-minute review card asks the user to say out loud. Fill it for every problem."),
}

const F = noteFields

/** A whole note. Anything left out starts empty. */
export const noteInput = z.object({
  ...F,
  kind: F.kind.default("concept"),
  gist: F.gist.default(""),
  understand: F.understand.default(""),
  animate: F.animate.default([]),
  code: F.code.default([]),
  sayIt: F.sayIt.default(""),
  keyPoints: F.keyPoints.default([]),
  questions: F.questions.default([]),
  followUps: F.followUps.default([]),
  signals: F.signals.default([]),
  statement: F.statement.default(""),
  difficulty: F.difficulty.default(null),
  link: F.link.default(null),
  patterns: F.patterns.default([]),
  starterCode: F.starterCode.default(""),
  solution: F.solution.default(""),
  harness: F.harness.default(""),
  testCases: F.testCases.default([]),
  timeLimitMin: F.timeLimitMin.default(null),
  recall: F.recall.default(null),
})
export type NoteInput = z.infer<typeof noteInput>

/** Only the fields being changed. */
export const noteChanges = z.object(noteFields).partial()
export type NoteChanges = z.infer<typeof noteChanges>
