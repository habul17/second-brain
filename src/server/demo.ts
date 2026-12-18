import "server-only"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { cards } from "@/db/schema"
import { noteInput } from "@/lib/note-input"
import { createNote } from "@/server/notes"
import { findSectionByName } from "@/server/sections"
import { findOrCreateTopic } from "@/server/topics"

const TWO_SUM_STARTER = `#include <bits/stdc++.h>
using namespace std;

class Solution {
public:
    vector<int> twoSum(vector<int>& numbers, int target) {

    }
};`

const TWO_SUM_SOLUTION = `#include <bits/stdc++.h>
using namespace std;

class Solution {
public:
    vector<int> twoSum(vector<int>& numbers, int target) {
        int l = 0, r = numbers.size() - 1;
        while (l < r) {
            int sum = numbers[l] + numbers[r];
            if (sum == target) return {l + 1, r + 1};
            if (sum < target) l++;
            else r--;
        }
        return {};
    }
};`

const TWO_SUM_HARNESS = `int main() {
    int n, target;
    cin >> n;
    vector<int> numbers(n);
    for (int& x : numbers) cin >> x;
    cin >> target;
    vector<int> r = Solution().twoSum(numbers, target);
    cout << r[0] << " " << r[1];
}`

/** Sample notes for a demo account: one per section, plus a DSA problem with runnable tests. Patterns before problems so they link. */
const SAMPLES = [
  {
    section: "Dev",
    topic: "React",
    note: {
      title: "What useEffect does",
      gist: "useEffect runs code after React updates the screen, to sync with something outside React, like a fetch or a timer. The dependency array decides when it runs again.",
      understand: `**useEffect** runs code *after* React has updated the screen.

Use it to sync a component with something outside React: a network request, a timer, a subscription.

1. React renders the component and updates the DOM.
2. Then it runs your effect.
3. If a value in the **dependency array** changes, React runs the cleanup from last time, then the effect again.
4. When the component is removed, React runs the cleanup one last time.

| Dependency array | When the effect runs |
|---|---|
| none | after every render |
| \`[]\` | once, after the first render |
| \`[id]\` | after the first render and whenever \`id\` changes |`,
      code: [
        {
          file: "Clock.tsx",
          code: `useEffect(() => {
  const id = setInterval(() => setNow(new Date()), 1000)
  return () => clearInterval(id)
}, [])`,
          notes: ["Starts a timer after the first render", "The returned function is the cleanup: it stops the timer", "[] means: run once, not on every render"],
        },
      ],
      sayIt: `**useEffect** runs code **after React renders**, to sync a component with something outside React, like a timer or a fetch. The **dependency array** decides when it runs again: no array means every render, an empty array means once, and \`[id]\` means whenever \`id\` changes. The function it returns is the **cleanup**, which React runs before the next run and when the component is removed, so timers and subscriptions don't leak.`,
      keyPoints: ["runs after render", "syncs with something outside React", "dependency array controls re-runs", "cleanup function prevents leaks"],
      questions: [
        { q: "When does an effect with an empty dependency array run?", a: "Once, after the first render. Its cleanup runs when the component is removed." },
        { q: "What is the cleanup function for?", a: "Undoing what the effect set up, like clearing a timer or unsubscribing, before the effect runs again or the component is removed." },
        { q: "What happens if you leave out the dependency array?", a: "The effect runs after every render." },
      ],
      followUps: [
        { q: "Why not fetch data directly in the component body?", a: "The body runs on every render and must stay pure. A fetch there would fire again on every render." },
        { q: "Why does an effect run twice in development?", a: "React Strict Mode mounts, unmounts and mounts again in development to check that the cleanup works." },
      ],
    },
  },
  {
    section: "DSA",
    topic: "Patterns",
    note: {
      kind: "pattern" as const,
      title: "Two Pointers",
      gist: "Two pointers walks two indexes through an array instead of checking every pair. On a sorted array, start at both ends and move one inward each step. O(n) time, O(1) space.",
      understand: `**Two pointers** walks two indexes through an array instead of checking every pair.

On a **sorted** array, start one pointer at each end:
1. Look at the two values.
2. If their sum is too small, move the left pointer right (to a bigger value).
3. If it is too big, move the right pointer left (to a smaller value).
4. Stop when they meet.

Each step throws away one value for good, so it's O(n) time instead of O(n²) for checking all pairs.`,
      animate: [
        { diagram: `flowchart LR
  a["1 · left"] --- b["3"] --- c["4"] --- d["6"] --- e["8 · right"]`, caption: "Target 10. Left points at 1, right at 8. 1 + 8 = 9, too small." },
        { diagram: `flowchart LR
  a["1 · out"] --- b["3 · left"] --- c["4"] --- d["6"] --- e["8 · right"]`, caption: "Too small, so left moves up to 3. 1 is ruled out. 3 + 8 = 11, too big." },
        { diagram: `flowchart LR
  a["1 · out"] --- b["3 · left"] --- c["4"] --- d["6 · right"] --- e["8 · out"]`, caption: "Too big, so right moves down to 6. 8 is ruled out. 3 + 6 = 9, too small." },
        { diagram: `flowchart LR
  a["1 · out"] --- b["3 · out"] --- c["4 · left"] --- d["6 · right"] --- e["8 · out"]`, caption: "Left moves up to 4. 4 + 6 = 10, found it in 3 moves instead of checking all 10 pairs." },
      ],
      sayIt: `**Two pointers** keeps two indexes, usually one at **each end of a sorted array**, and moves one of them each step based on a comparison. Each move **rules out one element for good**, so it takes **O(n) time and O(1) space**, instead of O(n²) for checking every pair.`,
      keyPoints: ["two indexes instead of nested loops", "needs sorted input or a clear rule for which pointer moves", "each move rules out an element", "O(n) time, O(1) space"],
      questions: [
        { q: "Why does the array usually need to be sorted?", a: "Sorting tells you which way to move: a sum that's too small can only grow by moving the left pointer right." },
        { q: "What is the time complexity, and why?", a: "O(n): every step moves a pointer inward, so there are at most n steps." },
        { q: "Name a problem that uses it.", a: "Two Sum II on a sorted array, Valid Palindrome, Container With Most Water." },
      ],
      followUps: [{ q: "What if the array isn't sorted?", a: "Sort it first for O(n log n), or use a hash map for O(n) time and O(n) space if you need the original indexes." }],
      signals: ["sorted array", "find a pair with a given sum", "palindrome check", "in place, O(1) extra space"],
    },
  },
  {
    section: "DSA",
    topic: "Arrays",
    note: {
      kind: "problem" as const,
      title: "Two Sum II (sorted array)",
      gist: "The array is sorted, so put one pointer at each end. Sum too small? Move the left one right. Too big? Move the right one left.",
      statement: `Given a **1-indexed** array of integers \`numbers\` sorted in non-decreasing order, find two numbers that add up to \`target\`. Return their indexes \`[index1, index2]\`, with \`1 <= index1 < index2\`.

There is exactly one solution, and you may not use the same element twice. Use only constant extra space.

**Example:** \`numbers = [2,7,11,15]\`, \`target = 9\` → \`[1,2]\`

**Constraints:** \`2 <= numbers.length <= 3 * 10^4\`, \`-1000 <= numbers[i] <= 1000\``,
      difficulty: "medium" as const,
      link: "https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/",
      patterns: ["Two Pointers"],
      sayIt: `So I return the 1-based indexes of the two numbers that add up to the target, and there's always exactly one answer. For example, [2, 7, 11, 15] with target 9 gives [1, 2]. The **brute force** checks every pair, which is **O(n²)**. Since the array is **sorted**, a better way is **two pointers**, one at each end: if the sum is too small I move left forward, if it's too big I move right back. That's **O(n) time and O(1) space**.`,
      keyPoints: ["brute force is O(n²)", "sorted, so use two pointers", "sum too small → move left, too big → move right", "O(n) time, O(1) space", "return 1-based indexes"],
      starterCode: TWO_SUM_STARTER,
      solution: TWO_SUM_SOLUTION,
      harness: TWO_SUM_HARNESS,
      testCases: [
        { input: "4\n2 7 11 15\n9", expected: "1 2" },
        { input: "3\n2 3 4\n6", expected: "1 3" },
        { input: "2\n-1 0\n-1", expected: "1 2" },
        { input: "5\n1 2 3 4 9\n13", expected: "4 5" },
      ],
      timeLimitMin: 25,
      recall: {
        summary: "Return the 1-based indexes of two numbers in a sorted array that add up to target. [2,7,11,15], 9 → [1,2]",
        brute: { pattern: "Nested loops", time: "O(n^2)", space: "O(1)" },
        better: { pattern: "Two Pointers", time: "O(n)", space: "O(1)" },
        clue: "The array is sorted, and you need a pair with a given sum → Two Pointers.",
        watchOut: ["Return 1-based indexes, not 0-based."],
        keyLines: "int l = 0, r = numbers.size() - 1;\nwhile (l < r) {\n  int sum = numbers[l] + numbers[r];\n  if (sum == target) return {l + 1, r + 1};\n  if (sum < target) l++; else r--;\n}",
      },
    },
  },
  {
    section: "AI",
    topic: "Search",
    note: {
      title: "What an embedding is",
      gist: "An embedding turns text into a list of numbers (a vector). Texts with similar meaning get vectors close together, which is how semantic search finds them.",
      understand: `An **embedding** is a list of numbers (a vector) that stands for the meaning of a piece of text.

A model turns text into a vector. Texts with similar meaning get vectors that point in similar directions.

To search by meaning:
1. Embed every document once and store the vectors.
2. Embed the search query.
3. Return the documents whose vectors are closest to the query's, usually by **cosine similarity**.

So "car" can find a note about "vehicles" even though the words differ.`,
      sayIt: `An **embedding** is a **vector of numbers** that a model produces to represent the **meaning** of text. Texts with similar meaning get vectors that are **close together**, which we measure with **cosine similarity**. That's what powers **semantic search**: I embed the documents once, embed the query, and return the nearest vectors, so a search finds matches even when the words are different.`,
      keyPoints: ["vector of numbers", "represents meaning", "similar meaning means close vectors", "cosine similarity", "used for semantic search"],
      questions: [
        { q: "How does semantic search use embeddings?", a: "Embed the documents once, embed the query, and return the documents with the closest vectors." },
        { q: "What does cosine similarity measure?", a: "How close two vectors' directions are: 1 means the same direction, 0 means unrelated." },
        { q: "Why can't keyword search find 'vehicle' when you type 'car'?", a: "Keyword search matches words. Embeddings match meaning, so different words with the same meaning still match." },
      ],
      followUps: [{ q: "Why combine it with keyword search?", a: "Embeddings can miss exact terms like names or error codes. Hybrid search merges both result lists, for example with Reciprocal Rank Fusion." }],
    },
  },
]

/** Fills a new demo brain with sample notes, all due now so the visitor can try a review straight away. */
export async function seedDemo(userId: string) {
  for (const { section, topic, note } of SAMPLES) {
    const found = await findSectionByName(userId, section)
    if (!found) continue
    const t = await findOrCreateTopic(userId, found.id, topic)
    await createNote(userId, t.id, noteInput.parse(note))
  }
  await db.update(cards).set({ due: new Date() }).where(eq(cards.userId, userId))
}
