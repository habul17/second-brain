import { z } from "zod"
import { EMPTY_NOTE, NoteEditor } from "@/components/editor/note-editor"
import { PageView } from "@/components/pages/page-view"
import { listPatterns } from "@/server/notes"
import { isOwner } from "@/server/owner"
import { listFolders, pageLinkMap, pageTitles } from "@/server/pages"
import { requireUser } from "@/server/session"
import { listAllTopics } from "@/server/topics"

export async function generateMetadata() {
  return { title: isOwner((await requireUser()).id) ? "New note" : "New page" }
}

export default async function NewNotePage({ searchParams }: PageProps<"/new">) {
  const user = await requireUser()
  if (!isOwner(user.id)) {
    // Everyone else writes a page: it opens ready to write, in the folder it was started from.
    const { folder } = await searchParams
    const folderId = z.uuid().safeParse(folder).success ? (folder as string) : null
    const [linkMap, folders, titles] = await Promise.all([pageLinkMap(user.id), listFolders(user.id), pageTitles(user.id)])
    return <PageView page={null} folderId={folderId} linkMap={linkMap} titles={titles} folders={folders} />
  }
  const { topic } = await searchParams
  const [topics, patterns] = await Promise.all([listAllTopics(user.id), listPatterns(user.id)])
  const topicId = typeof topic === "string" && topics.some((t) => t.id === topic) ? topic : undefined
  return <NoteEditor initial={EMPTY_NOTE} topicId={topicId} topics={topics} patternTitles={patterns.map((p) => p.title)} />
}
