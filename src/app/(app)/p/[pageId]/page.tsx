import { notFound } from "next/navigation"
import { z } from "zod"
import { PageView } from "@/components/pages/page-view"
import { cardCount } from "@/server/cards"
import { getPage, listFolders, pageLinkMap, pageTitles } from "@/server/pages"
import { requireUser } from "@/server/session"

async function load(pageId: string) {
  if (!z.uuid().safeParse(pageId).success) notFound()
  const user = await requireUser()
  const page = await getPage(user.id, pageId)
  if (!page) notFound()
  return { user, page }
}

export async function generateMetadata({ params }: PageProps<"/p/[pageId]">) {
  const { page } = await load((await params).pageId)
  return { title: page.title }
}

/** Reading (or writing) a page, in focus mode. */
export default async function PagePage({ params, searchParams }: PageProps<"/p/[pageId]">) {
  const { user, page } = await load((await params).pageId)
  // Opened from a review: X goes back to it. Only the app's own review address is allowed.
  const { from } = await searchParams
  const closeTo = typeof from === "string" && /^\/review(\?[\w=&-]*)?$/.test(from) ? from : undefined
  const [linkMap, cards, folders, titles] = await Promise.all([pageLinkMap(user.id), cardCount(user.id, page.id), listFolders(user.id), pageTitles(user.id)])
  return <PageView key={page.id} page={{ id: page.id, title: page.title, body: page.body }} folderId={page.folderId} linkMap={linkMap} titles={titles} cards={cards} folders={folders} closeTo={closeTo} />
}
