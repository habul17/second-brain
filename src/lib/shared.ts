/**
 * What another app shared (Android's Share menu) as a page: the text, plus the link if the text doesn't have it.
 * Android often puts the link inside the text, and some apps send only a title.
 */
export function sharedPage(input: { title?: string; text?: string; url?: string }) {
  const text = (input.text ?? "").trim()
  const url = (input.url ?? "").trim() || (/^https?:\/\/\S+$/.test(text) ? text : "")
  const body = !url || text.includes(url) ? text : text ? `${text}\n\n${url}` : url
  const firstLine = text
    .split("\n")
    .map((l) => l.replace(/https?:\/\/\S+/g, "").trim())
    .find(Boolean)
  let host = ""
  try {
    host = url ? new URL(url).hostname.replace(/^www\./, "") : ""
  } catch {}
  const title = (input.title?.trim() || firstLine || host || "Shared").slice(0, 120)
  return { title, body: body || title }
}
