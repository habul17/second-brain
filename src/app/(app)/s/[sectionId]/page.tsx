import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, Plus } from "lucide-react"
import { z } from "zod"
import { cn } from "cn"
import { NoteRowMenu } from "@/components/note/archive"
import { NewTopicButton, SectionMenu } from "@/components/section-actions"
import { Circle, PenLine, Underline } from "@/components/scribbles"
import { TopicMap } from "@/components/section/topic-map"
import { FolderMenu } from "@/components/tree/topic-tree"
import { getSection, listSections } from "@/server/sections"
import { requireUser } from "@/server/session"
import { sectionTree, type TreeTopic } from "@/server/topics"

async function load(sectionId: string) {
  if (!z.uuid().safeParse(sectionId).success) notFound()
  const user = await requireUser()
  const section = await getSection(user.id, sectionId)
  if (!section) notFound()
  return { user, section }
}

export async function generateMetadata({ params }: PageProps<"/s/[sectionId]">) {
  const { section } = await load((await params).sectionId)
  return { title: section.name }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`
const count = (notes: TreeTopic["notes"]) => {
  const due = notes.filter((n) => n.due).length
  return due > 0 ? `${plural(notes.length, "note")} · ${due} due` : plural(notes.length, "note")
}

export default async function SectionPage({ params, searchParams }: PageProps<"/s/[sectionId]">) {
  const { user, section } = await load((await params).sectionId)
  const { topic: topicId } = await searchParams
  const [topics, all] = await Promise.all([sectionTree(user.id, section.id), listSections(user.id)])
  const childrenOf = (id: string) => topics.filter((t) => t.parentId === id)
  const notesIn = (t: TreeTopic) => [t, ...childrenOf(t.id)].flatMap((x) => x.notes)
  // A topic that was just deleted falls back to the map.
  const open = topics.find((t) => t.id === topicId)
  if (open) return <TopicPage sectionId={section.id} sectionName={section.name} topic={open} subtopics={childrenOf(open.id)} notes={notesIn(open)} />

  const notes = topics.flatMap((t) => t.notes)

  return (
    <div className="mx-auto grid w-full max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-12 sm:gap-8">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 sm:flex sm:flex-wrap sm:items-end sm:gap-x-6 sm:gap-y-3">
        <div className="contents sm:grid sm:min-w-0 sm:flex-1 sm:gap-1">
          <Link href="/" className="flex w-fit max-sm:col-span-2 items-center gap-1 text-[0.9rem] text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" /> Home
          </Link>
          <h1 className="mt-1 truncate text-[2.2rem] leading-tight font-semibold tracking-tight sm:text-[2.6rem] sm:font-medium">{section.name}</h1>
          <Underline className="hidden w-36 sm:block" />
          <p className={cn("mt-1 font-hand max-sm:col-span-2 text-[1.4rem] text-muted-foreground", !section.paused && "hidden sm:block")}>{section.paused ? `${plural(notes.length, "note")} · reviews paused` : count(notes)}</p>
        </div>
        <div className="flex items-center gap-4 max-sm:-mr-2">
          {topics.length > 0 && <NewTopicButton sectionId={section.id} size="hand" />}
          <SectionMenu section={section} order={all.map((s) => s.id)} topicCount={topics.length} noteCount={notes.length} />
        </div>
      </div>

      {topics.length === 0 ? (
        <div className="grid justify-items-start gap-4">
          <p className="max-w-sm leading-relaxed text-muted-foreground">
            Start with a topic, like React or Two pointers. Then add notes inside it, by hand or from Claude.
          </p>
          <NewTopicButton sectionId={section.id} size="lg" />
        </div>
      ) : (
        <TopicMap
          sectionId={section.id}
          sectionName={section.name}
          topics={topics.filter((t) => !t.parentId).map((t) => {
            const inside = notesIn(t)
            return { id: t.id, name: t.name, noteCount: inside.length, dueCount: inside.filter((n) => n.due).length }
          })}
        />
      )}
    </div>
  )
}

/** One topic opened from the map: its notes, grouped by subtopic. */
function TopicPage({ sectionId, sectionName, topic, subtopics, notes }: { sectionId: string; sectionName: string; topic: TreeTopic; subtopics: TreeTopic[]; notes: TreeTopic["notes"] }) {
  const groups = [...subtopics.map((s) => ({ topic: s, title: s.name })), ...(topic.notes.length || !subtopics.length ? [{ topic, title: subtopics.length ? "Other notes" : null }] : [])]
  return (
    <div className="mx-auto grid w-full max-w-[680px] grid-cols-[minmax(0,1fr)] gap-12 sm:gap-9">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 sm:flex sm:flex-wrap sm:items-end sm:gap-x-6 sm:gap-y-3">
        <div className="contents sm:grid sm:min-w-0 sm:flex-1 sm:gap-1">
          <Link href={`/s/${sectionId}`} className="flex w-fit max-sm:col-span-2 items-center gap-1 text-[0.9rem] text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" /> {sectionName} map
          </Link>
          <h1 className="mt-1 truncate text-[2.2rem] leading-tight font-semibold tracking-tight sm:font-hand sm:text-[3.4rem] sm:leading-none sm:font-bold sm:tracking-normal">{topic.name}</h1>
          <Underline className="hidden w-36 sm:block" />
          <p className="mt-1 hidden font-hand text-[1.4rem] text-muted-foreground sm:block">{count(notes)}</p>
        </div>
        <div className="flex items-center gap-3 max-sm:-mr-2">
          <Link href={`/new?topic=${topic.id}`} className="rounded-md font-hand text-xl whitespace-nowrap hover:text-mark sm:text-2xl">
            + new note
          </Link>
          <FolderMenu sectionId={sectionId} topic={topic} depth={0} noteCount={notes.length} hasSubtopics={subtopics.length > 0} shown subtopics={subtopics} />
        </div>
      </div>

      {groups.map(({ topic: g, title }) => (
        <section key={g.id} className="grid gap-3 sm:gap-1">
          {title && (
            <div className="group flex items-center gap-2">
              <h2 className="text-lg font-semibold text-muted-foreground sm:font-hand sm:text-[1.6rem] sm:font-bold">{title}</h2>
              {g.id !== topic.id && (
                <div className="hidden sm:contents">
                  <FolderMenu sectionId={sectionId} topic={g} depth={1} noteCount={g.notes.length} hasSubtopics={false} />
                </div>
              )}
            </div>
          )}
          {g.notes.length === 0 ? (
            <Link href={`/new?topic=${g.id}`} className="flex min-h-[50px] items-center gap-2 text-muted-foreground hover:text-foreground">
              <Plus className="size-4" /> New note
            </Link>
          ) : (
            <ul className="grid">
              {g.notes.map((n) => (
                <li key={n.id} className="group relative flex items-center gap-2">
                  <Link href={`/n/${n.id}`} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-4 py-2 hover:text-mark sm:min-h-[52px]">
                    <span className="min-w-0 flex-1 truncate">{n.title}</span>
                    {n.weak && <span className="shrink-0 font-hand text-xl text-muted-foreground">weak</span>}
                    {n.due && (
                      <span className="relative shrink-0 px-3.5 py-1 font-hand text-xl">
                        due
                        <Circle className="inset-0 size-full" />
                      </span>
                    )}
                  </Link>
                  <NoteRowMenu noteId={n.id} title={n.title} />
                  <PenLine />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
