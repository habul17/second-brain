/**
 * The tiny first note for each choice on the first screen. The visitor reads it, says it back, rates it;
 * when they keep their progress it becomes their first real note, with that first rating.
 */
export type Pick = "dsa" | "web" | "ai"

export interface StartNote {
  label: string
  section: string
  topic: string
  title: string
  /** 5 short lines, shown as the note. */
  lines: string[]
  question: string
  /** What the spoken answer should cover: ticked as they're heard. */
  points: string[]
  sayIt: string
}

export const START_NOTES: Record<Pick, StartNote> = {
  dsa: {
    label: "DSA",
    section: "DSA",
    topic: "Patterns › Binary Search",
    title: "Binary search",
    lines: ["Works on a sorted array.", "Look at the middle.", "Too small? Go right.", "Too big? Go left.", "O(log n) time."],
    question: "What is binary search?",
    points: ["Works on a sorted array.", "Look at the middle.", "Drop the half that can't hold it."],
    sayIt:
      "**Binary search** finds a value in a **sorted** array. I look at the **middle**: if it's too small I search the right half, if it's too big the left half. Each step drops half the array, so it's **O(log n)** time and O(1) space.",
  },
  web: {
    label: "Web dev",
    section: "Dev",
    topic: "React",
    title: "useEffect in short",
    lines: [
      "useEffect runs code after React updates the screen.",
      "Use it to sync with things outside React: a fetch, a timer.",
      "The dependency array says when it runs again.",
      "An empty array [] means: run once.",
      "The function it returns is the cleanup.",
    ],
    question: "What does useEffect do?",
    points: ["Runs after render.", "Syncs with something outside React.", "The dependency array controls when it runs again."],
    sayIt:
      "**useEffect** runs code **after React renders**, to sync a component with something outside React, like a fetch or a timer. The **dependency array** decides when it runs again, and the function it returns is the **cleanup**.",
  },
  ai: {
    label: "AI",
    section: "AI",
    topic: "Embeddings",
    title: "Embeddings in short",
    lines: [
      "An embedding turns text into a list of numbers: a vector.",
      "Texts with similar meaning get vectors close together.",
      "Closeness is often measured with cosine similarity.",
      "Semantic search embeds the question, then finds the closest texts.",
      "A trained model makes the numbers.",
    ],
    question: "What is an embedding?",
    points: ["Text becomes a vector of numbers.", "Similar meaning, close vectors.", "Used for semantic search."],
    sayIt:
      "An **embedding** turns text into a **vector** of numbers. Texts with **similar meaning** get vectors that are **close together**, so **semantic search** can embed the question and return the closest texts.",
  },
}

/** The note body saved for the user: the same 5 lines, as bullets. */
export function startNoteMarkdown(n: StartNote) {
  return n.lines.map((l) => `- ${l}`).join("\n")
}
