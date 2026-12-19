/**
 * The tiny first page everyone reads in the 2-minute start, and its one card.
 * When they keep their progress it becomes their first page, with that card already answered once.
 */
export const START_PAGE = {
  title: "How to remember anything",
  lines: ["Reading again feels like learning, but fades.", "Trying to remember it makes it stick.", "Best right before you forget it."],
  question: "What makes something stick?",
  answer: "Trying to remember it, without looking.",
}

/** The page body saved for the user: the same lines, as bullets. */
export const startPageMarkdown = () => START_PAGE.lines.map((l) => `- ${l}`).join("\n")
