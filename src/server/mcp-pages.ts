import "server-only"
import { and, count, eq, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { createMcpHandler } from "mcp-handler"
import { z } from "zod"
import { db } from "@/db"
import { pages } from "@/db/schema"
import { noZeros } from "@/lib/clean-text"
import { versionOf } from "@/lib/page-version"
import { withoutWords } from "@/server/safe-error"
import { createFolder, createPage, getPage, listLibrary, PageError, savePage, searchPages, type LibraryFolder } from "@/server/pages"

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
const pageUrl = (id: string) => `${APP_URL}/p/${id}`
const MAX_LIBRARY_PAGES = 20_000

/** Read by Claude when it connects. The simple app: Claude writes pages; the user makes their own cards. */
const INSTRUCTIONS = `Second Brain keeps what the user learns as pages in folders, like Notion or Obsidian. Every day it asks them their own flashcards, so they don't forget.

When to save
- Save a page when the user asks (e.g. "save this to my second brain").
- Call search_pages first. If a page on the idea already exists, read it with get_page and use update_page instead of making a copy.
- One idea per page. The title names the idea in a few words, e.g. "How vaccines work".

Where it goes
- Call list_folders and put the page in the folder that fits, e.g. "Biology/Cells". A folder that doesn't exist yet is made for you. Ask the user if no folder fits.

How to write it
- Markdown. Plain, simple English. Short lines and short sections: the user has ADHD.
- Start with the main idea in 1 to 3 lines, then the details, then a small example.
- Link other pages with [[Exact page title]].
- Formulas: $x^2$ inside a line, $$x^2$$ on a line of its own (LaTeX).

Cards
- The user picks their own cards: on a page, "Make cards from this page" offers lines written as "Word: meaning", a line ending in "?" with its answer on the next line, and sentences with **bold** words (the bold part is hidden). Nothing becomes a card on its own.
- So write the few key facts on each page in one of those forms. Don't make cards yourself.

After saving, give the user the page's link.`

type Ctx = { http?: { authInfo?: { extra?: Record<string, unknown> } } }

function userOf(ctx: Ctx) {
  const id = ctx.http?.authInfo?.extra?.userId
  if (typeof id !== "string") throw new Error("Not signed in. Add your Second Brain key to the connection.")
  return id
}

const json = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] })
const fail = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true })

/** What Claude is told when a save fails: a reason it can act on, never the database's own words. */
function saveFailed(e: unknown) {
  if (e instanceof PageError) return fail(e.message)
  console.error("Claude couldn't save a page", withoutWords(e))
  return fail("Couldn't save the page. Try again.")
}

function refresh() {
  revalidatePath("/", "layout")
}

/** "Biology/Cells" for each folder. */
function folderPaths(list: LibraryFolder[]) {
  const byId = new Map(list.map((f) => [f.id, f]))
  const paths = new Map<string, string>()
  for (const f of list) {
    const names: string[] = []
    for (let at: LibraryFolder | undefined = f; at && names.length < 50; at = at.parentId ? byId.get(at.parentId) : undefined) names.unshift(at.name)
    paths.set(f.id, names.join("/"))
  }
  return paths
}

const folderName = z.string().overwrite(noZeros).trim().min(1).max(80)

/** Finds the folder at "A/B/C" (any case), making the missing ones. */
async function folderAt(userId: string, path: string) {
  const names = path.split("/").map((n) => n.trim()).filter(Boolean)
  if (!names.length) return null
  if (names.length > 10) throw new PageError("Use at most 10 folders deep.")
  for (const n of names) if (!folderName.safeParse(n).success) throw new PageError("Each folder name is 1 to 80 characters.")
  const { folders } = await listLibrary(userId)
  let parentId: string | null = null
  for (const name of names) {
    const have = folders.find((f) => f.parentId === parentId && f.name.trim().toLowerCase() === name.toLowerCase())
    parentId = have ? have.id : (await createFolder(userId, parentId, name)).id
  }
  return parentId
}

/** By its link, its id or its exact title. Two pages with that title: asks which one, never guesses. */
async function findPage(userId: string, ref: string) {
  const id = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(ref.trim())
  if (id && (id[0].length === ref.trim().length || ref.includes("/p/"))) return getPage(userId, id[0])
  const [row, other] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.userId, userId), sql`lower(trim(${pages.title})) = ${ref.trim().toLowerCase()}`))
    .limit(2)
  if (other) throw new PageError(`More than one page is called "${ref}". Use search_pages and send the page's link instead of its title.`)
  return row ?? null
}

const title = z.string().overwrite(noZeros).trim().min(1).max(200)
const body = z.string().overwrite(noZeros).max(200_000)

export const pagesMcpHandler = createMcpHandler(
  (server) => {
    server.registerTool(
      "list_folders",
      {
        title: "List folders",
        description: "Every folder (as a path like \"Biology/Cells\") with how many pages it has. Use it to pick where a new page goes.",
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true },
      },
      async (_args, ctx) => {
        const lib = await listLibrary(userOf(ctx))
        const paths = folderPaths(lib.folders)
        const counts = new Map<string | null, number>()
        for (const p of lib.pages) counts.set(p.folderId, (counts.get(p.folderId) ?? 0) + 1)
        return json({
          folders: lib.folders.map((f) => ({ folder: paths.get(f.id), pages: counts.get(f.id) ?? 0 })).sort((a, b) => a.folder!.localeCompare(b.folder!)),
          pagesOutsideFolders: counts.get(null) ?? 0,
        })
      },
    )

    server.registerTool(
      "search_pages",
      {
        title: "Search pages",
        description: "Find pages by words in their title or text (typos in titles are fine). Use it before making a page, to avoid copies.",
        inputSchema: z.object({ query: z.string().min(1).max(200).describe("Words to look for") }),
        annotations: { readOnlyHint: true },
      },
      async ({ query }, ctx) => {
        const userId = userOf(ctx)
        const [hits, lib] = await Promise.all([searchPages(userId, query, 10), listLibrary(userId)])
        const paths = folderPaths(lib.folders)
        const folderOf = new Map(lib.pages.map((p) => [p.id, p.folderId]))
        return json(hits.map((h) => ({ title: h.title, folder: paths.get(folderOf.get(h.id) ?? "") ?? null, url: pageUrl(h.id) })))
      },
    )

    server.registerTool(
      "get_page",
      {
        title: "Read a page",
        description: "A page's full text (Markdown), its folder and its link.",
        inputSchema: z.object({ page: z.string().min(1).describe("The page's link or exact title") }),
        annotations: { readOnlyHint: true },
      },
      async ({ page }, ctx) => {
        const userId = userOf(ctx)
        let row: Awaited<ReturnType<typeof findPage>>
        try {
          row = await findPage(userId, page)
        } catch (e) {
          return saveFailed(e)
        }
        if (!row) return fail(`No page called "${page}". Try search_pages.`)
        const folder = row.folderId ? folderPaths((await listLibrary(userId)).folders).get(row.folderId) : null
        return json({ title: row.title, folder: folder ?? null, body: row.body, version: versionOf(row), url: pageUrl(row.id) })
      },
    )

    server.registerTool(
      "create_page",
      {
        title: "Save a new page",
        description: "Save a new page in a folder. Missing folders are made. Returns the page's link: give it to the user.",
        inputSchema: z.object({
          title: title.describe("A few words naming the idea"),
          body: body.describe("The page in Markdown, without the title as a heading"),
          folder: z.string().max(900).optional().describe('Folder path, e.g. "Biology/Cells". Leave out to save it outside any folder.'),
        }),
      },
      async (args, ctx) => {
        const userId = userOf(ctx)
        try {
          const [{ n }] = await db.select({ n: count() }).from(pages).where(eq(pages.userId, userId))
          if (n >= MAX_LIBRARY_PAGES) return fail(`The Library is full (${MAX_LIBRARY_PAGES.toLocaleString("en")} pages).`)
          const folderId = args.folder ? await folderAt(userId, args.folder) : null
          const page = await createPage(userId, folderId, { title: args.title, body: args.body })
          refresh()
          return json({ saved: args.title, url: pageUrl(page.id) })
        } catch (e) {
          return saveFailed(e)
        }
      },
    )

    server.registerTool(
      "update_page",
      {
        title: "Change a page",
        description: "Replace a page's title and/or text. Read it with get_page first, and send the whole new text (it replaces the old one) with the version get_page gave you.",
        inputSchema: z.object({
          page: z.string().min(1).describe("The page's link or exact title"),
          title: title.optional().describe("New title (leave out to keep it)"),
          body: body.optional().describe("The whole new text in Markdown (leave out to keep it)"),
          version: z.string().max(20).optional().describe("The version from get_page. Needed when you send a body."),
        }),
      },
      async (args, ctx) => {
        const userId = userOf(ctx)
        let row: Awaited<ReturnType<typeof findPage>>
        try {
          row = await findPage(userId, args.page)
          if (!row) return fail(`No page called "${args.page}". Try search_pages.`)
          // The user may have written on it since Claude read it: their words are never replaced unseen.
          if (args.body !== undefined && !args.version) return fail("Read the page with get_page first, then send the version it gives you.")
          const saved = await savePage(userId, row.id, { title: args.title ?? row.title, body: args.body ?? row.body }, [args.version ?? versionOf(row)])
          if (saved === "gone") return fail("That page was deleted.")
          if (saved === "changed") return fail("The page changed since you read it. Read it again with get_page, put your change into the new text, and send its new version.")
        } catch (e) {
          return saveFailed(e)
        }
        refresh()
        return json({ saved: args.title ?? row.title, url: pageUrl(row.id) })
      },
    )
  },
  { serverInfo: { name: "second-brain", version: "1.0.0" }, instructions: INSTRUCTIONS },
)
