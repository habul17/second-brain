// Turns the files of a Notion or Obsidian export into pages and folders.
// Pure functions (no browser, no server), so they're easy to test.

export type NoteFile = { path: string; text: string }
export type ImportItem = { path: string[]; title: string; body: string }

/** The longest page we bring in as one page. Longer ones become parts, so nothing is cut. */
export const PART_LIMIT = 100_000
/** The most pages one import brings in. */
export const MAX_PAGES = 5_000

const NOTION_ID = /\s+(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i
const NOTE_EXT = /\.(md|markdown|txt)$/i

export const isNote = (path: string) => NOTE_EXT.test(path)

/** Files nobody would call a note: app settings, trash, macOS leftovers. They're left out without counting as skipped. */
export function isJunk(path: string) {
  const parts = path.split("/")
  const file = parts.at(-1) ?? ""
  return parts.some((p) => p.startsWith(".") || p === "__MACOSX") || file.startsWith("._") || file === "Thumbs.db" || file === "desktop.ini"
}

/** Notion puts an id after every name ("Biology 1a2b…"). */
const stripId = (name: string) => name.replace(NOTION_ID, "").trim()
const withoutExt = (name: string) => name.replace(/\.[^./]+$/, "")

export function cleanTitle(base: string) {
  return stripId(base).replace(/\s+/g, " ").slice(0, 200).trim() || "Untitled"
}

export function cleanFolder(name: string) {
  return stripId(name).replace(/\s+/g, " ").slice(0, 80).trim() || "Untitled"
}

const normal = (path: string) => path.replace(/\\/g, "/").replace(/^(\.?\/)+/, "")

/** "a/b/../c.md" → "a/c.md". Null if it climbs out of the export. */
function resolve(dir: string[], rel: string) {
  const out = [...dir]
  for (const part of rel.split("/")) {
    if (part === "" || part === ".") continue
    if (part === "..") {
      if (!out.length) return null
      out.pop()
    } else out.push(part)
  }
  return out.join("/")
}

function decode(url: string) {
  try {
    return decodeURIComponent(url)
  } catch {
    return url
  }
}

// [[Title]] and [[Title|label]] links can't hold these.
const linkable = (title: string) => !/[[\]|]/.test(title)

function wikiLink(title: string, label: string) {
  if (!linkable(title)) return label || title
  return !label || label.trim().toLowerCase() === title.toLowerCase() ? `[[${title}]]` : `[[${title}|${label.replace(/[[\]|]/g, "")}]]`
}

type Ctx = { dir: string[]; titleOf: Map<string, string>; titles: Set<string> }

/** Settings lines at the top (Obsidian "frontmatter"). A page can also just start with a line across it ("---"). */
const SETTINGS = /^---[ \t]*\n(?=[\w"'-][^\n]*:)([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/
const oneStyle = (text: string) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")

/** The title written in the settings lines. Our own download puts it there when a file can't have that name ("What is DNA?"). */
function titleIn(text: string) {
  const line = SETTINGS.exec(oneStyle(text))?.[1].match(/^title:[ \t]*(.+)$/m)?.[1].trim()
  if (!line) return null
  try {
    if (line.startsWith('"')) return cleanTitle(String(JSON.parse(line)))
  } catch {}
  return cleanTitle(line.replace(/^(['"])(.*)\1$/, "$2"))
}

/** Links and pictures, outside code blocks. */
function fixLine(text: string, ctx: Ctx) {
  return (
    text
      // Pictures stored in the export can't come along (yet). Pictures on the web stay.
      .replace(/!\[([^\]]*)\]\((?:<([^>]+)>|([^)\s]+))(?:\s+"[^"]*")?\)/g, (all, _alt, a, b) => (/^https?:\/\//i.test(a ?? b) ? all : ""))
      // Obsidian embeds: a picture goes, another note becomes a link to it.
      .replace(/!\[\[([^\]]+)\]\]/g, (_, inner: string) => {
        const target = inner.split("|")[0].split("#")[0].trim()
        if (/\.[a-z0-9]+$/i.test(target) && !isNote(target)) return ""
        return target ? wikiLink(cleanTitle(withoutExt(target.split("/").at(-1)!)), "") : ""
      })
      // Obsidian links: [[folder/Note#Heading|label]] → [[Note|label]].
      .replace(/\[\[([^\]]+)\]\]/g, (_, inner: string) => {
        const [rawTarget, ...rest] = inner.split("|")
        const label = rest.join("|").trim()
        // A page whose own name has a # or a dot ("C# basics", "Node.js").
        if (ctx.titles.has(rawTarget.trim().toLowerCase())) return wikiLink(rawTarget.trim(), label)
        const [target, heading] = rawTarget.split("#")
        const name = target.trim().split("/").at(-1) ?? ""
        if (!name) return label || (heading ?? "").replace(/^\^/, "").trim()
        if (/\.[a-z0-9]+$/i.test(name) && !isNote(name)) return label || name
        return wikiLink(cleanTitle(withoutExt(name)), label)
      })
      // Notion links point at the other page's file: [label](Other%20Page%20<id>.md).
      .replace(/\[([^\]]*)\]\((?:<([^>]+)>|([^)\s]+))(?:\s+"[^"]*")?\)/g, (all, label: string, a, b) => {
        const url: string = a ?? b
        if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("#")) return all
        const path = decode(url.split("#")[0])
        if (!path) return all
        const base = path.split("/").at(-1) ?? ""
        if (!isNote(base)) return label || base
        const found = ctx.titleOf.get(resolve(ctx.dir, path) ?? "")
        return wikiLink(found ?? cleanTitle(withoutExt(base)), label)
      })
  )
}

/** Fixes links and pictures everywhere except inside ``` code blocks. */
function fixLinks(body: string, ctx: Ctx) {
  let inCode = false
  return body
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        inCode = !inCode
        return line
      }
      return inCode ? line : fixLine(line, ctx)
    })
    .join("\n")
}

export function cleanBody(text: string, title: string, ctx: Ctx) {
  let body = oneStyle(text).replace(SETTINGS, "")
  // Notion repeats the title as the first heading.
  body = body.replace(/^\s*#\s+(.+)\n?/, (line, h: string) => (cleanTitle(h).toLowerCase() === title.toLowerCase() ? "" : line))
  body = fixLinks(body, ctx)
  // Removing pictures can leave runs of empty lines (code blocks keep theirs).
  return body.replace(/(?:^|\n)[ \t]*(```|~~~)[\s\S]*?\n[ \t]*\1|\n{3,}/g, (m, fence) => (fence ? m : "\n\n")).replace(/^\n+/, "").trimEnd()
}

/** A very long page becomes parts, cut between paragraphs. */
export function splitLong(body: string, limit = PART_LIMIT) {
  const parts: string[] = []
  let rest = body
  while (rest.length > limit) {
    let cut = rest.lastIndexOf("\n\n", limit)
    if (cut < limit / 2) cut = rest.lastIndexOf("\n", limit)
    if (cut < limit / 2) cut = limit
    // Never cut an emoji in half.
    const code = rest.charCodeAt(cut - 1)
    if (code >= 0xd800 && code <= 0xdbff) cut--
    parts.push(rest.slice(0, cut).trimEnd())
    rest = rest.slice(cut).replace(/^\n+/, "")
  }
  parts.push(rest)
  return parts
}

/** Names that are an export's id, not a name a person gave. */
const looksMade = (name: string) => !name || /^export([-_ ]|$)/i.test(name) || /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}/i.test(name)

export function toPages(files: NoteFile[], zipName: string | null) {
  let paths = files.map((f) => normal(f.path).split("/").filter(Boolean))

  // A zip of a vault folder puts everything inside "My vault/". That folder becomes the import's own folder instead.
  const dropped: string[] = []
  while (paths.length && paths.every((p) => p.length > 1 && p[0] === paths[0][0])) {
    dropped.push(paths[0][0])
    paths = paths.map((p) => p.slice(1))
  }

  const dirs = new Set<string>()
  for (const p of paths) for (let i = 1; i < p.length; i++) dirs.add(p.slice(0, i).join("/"))

  const notion = paths.some((p) => NOTION_ID.test(withoutExt(p.at(-1)!)))
  const titleOf = new Map(paths.map((p, i) => [p.join("/"), titleIn(files[i].text) ?? cleanTitle(withoutExt(p.at(-1)!))]))
  const titles = new Set([...titleOf.values()].map((t) => t.toLowerCase()))

  const items: ImportItem[] = []
  files.forEach((f, i) => {
    const p = paths[i]
    const dir = p.slice(0, -1)
    const base = withoutExt(p.at(-1)!)
    const title = titleOf.get(p.join("/"))!
    // A page with sub-pages (Notion) or a folder note (Obsidian) sits beside a folder of the same name: put it inside.
    const home = dirs.has([...dir, base].join("/")) ? [...dir, base] : dir
    const parts = splitLong(cleanBody(f.text, title, { dir, titleOf, titles }))
    parts.forEach((body, n) => {
      const suffix = n ? ` (part ${n + 1})` : ""
      items.push({ path: home.map(cleanFolder), title: title.slice(0, 200 - suffix.length) + suffix, body })
    })
  })

  // Folders in order, then pages A–Z, so the import fills in the way the Library shows it.
  items.sort((a, b) => a.path.join("/").localeCompare(b.path.join("/")) || a.title.localeCompare(b.title))

  const names = [zipName && withoutExt(zipName), ...dropped].map((n) => (n ? cleanFolder(n) : "")).filter((n) => n && n !== "Untitled" && !looksMade(n))
  const root = names.shift() ?? (notion ? "Notion" : "Imported")
  // The folders everything was in keep their names too, inside the import's folder.
  const inside = names.filter((n) => n.toLowerCase() !== root.toLowerCase())
  for (const item of items) item.path.unshift(...inside)

  return { root, items: items.slice(0, MAX_PAGES), over: Math.max(0, items.length - MAX_PAGES) }
}
