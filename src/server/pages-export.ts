import "server-only"
import { asc, eq } from "drizzle-orm"
import { strToU8, zipSync, type Zippable } from "fflate"
import { db } from "@/db"
import { folders, pageCards, pages } from "@/db/schema"

const safe = (name: string) => name.replace(/[\\/:*?"<>|\n\r]+/g, "-").trim().replace(/^\.+/, "").slice(0, 100) || "Untitled"

/** One CSV cell: quoted, with inner quotes doubled. */
const cell = (s: string) => `"${s.replace(/"/g, '""')}"`

/**
 * The simple app's download: every page as a Markdown file in its folders (opens in Obsidian, or Import brings it back),
 * plus cards.csv with every card (Page, Question, Answer).
 */
export async function buildPagesExport(userId: string) {
  const [folderRows, pageRows, cardRows] = await Promise.all([
    db.select({ id: folders.id, parentId: folders.parentId, name: folders.name }).from(folders).where(eq(folders.userId, userId)),
    db.select({ id: pages.id, folderId: pages.folderId, title: pages.title, body: pages.body }).from(pages).where(eq(pages.userId, userId)).orderBy(asc(pages.createdAt)),
    db.select({ pageId: pageCards.pageId, front: pageCards.front, back: pageCards.back }).from(pageCards).where(eq(pageCards.userId, userId)).orderBy(asc(pageCards.createdAt)),
  ])

  const byId = new Map(folderRows.map((f) => [f.id, f]))
  const pathOf = (folderId: string | null) => {
    const names: string[] = []
    // The depth cap guards against a loop in bad data.
    for (let f = folderId ? byId.get(folderId) : undefined; f && names.length < 50; f = f.parentId ? byId.get(f.parentId) : undefined) names.unshift(safe(f.name))
    return names
  }

  const files: Zippable = {}
  const used = new Set<string>()
  const titleOf = new Map<string, string>()
  for (const p of pageRows) {
    titleOf.set(p.id, p.title)
    const dir = pathOf(p.folderId)
    let path = [...dir, `${safe(p.title)}.md`].join("/")
    for (let i = 2; used.has(path.toLowerCase()); i++) path = [...dir, `${safe(p.title)} ${i}.md`].join("/")
    used.add(path.toLowerCase())
    // A name a file can't have ("What is DNA?") goes on top, so importing it again brings the real title back.
    const asIs = path.split("/").at(-1) === `${p.title}.md` && !p.body.startsWith("---")
    files[path] = strToU8(asIs ? p.body : `---\ntitle: ${JSON.stringify(p.title)}\n---\n\n${p.body}`)
  }

  if (cardRows.length) {
    const lines = ["Page,Question,Answer", ...cardRows.map((c) => [titleOf.get(c.pageId) ?? "", c.front, c.back].map(cell).join(","))]
    // The BOM makes Excel read the file as UTF-8.
    files["cards.csv"] = strToU8("\uFEFF" + lines.join("\r\n") + "\r\n")
  }
  return zipSync(files, { level: 6 })
}
