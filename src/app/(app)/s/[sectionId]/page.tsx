import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, Plus } from "lucide-react"
import { z } from "zod"
import { cn } from "cn"
import { Info } from "@/components/info"
import { PageTitle, QuietButton } from "@/components/kit"
import { NoteRowMenu } from "@/components/note/archive"
import { NewTopicButton, SectionMenu } from "@/components/section-actions"
import { Circle } from "@/components/scribbles"
import { TopicMap } from "@/components/section/topic-map"
import { FolderMenu } from "@/components/tree/topic-tree"
import { getSection, listSections } from "@/server/sections"
import { requireOwner } from "@/server/session"
import { sectionTree, type TreeTopic } from "@/server/topics"

async function load(sectionId: string) {
  if (!z.uuid().safeParse(sectionId).success) notFound()
  const user = await requireOwner()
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
    <div className="grid w-full grid-cols-[minmax(0,1fr)] gap-12 sm:gap-8">
      <Head
        back={{ href: "/library", label: "Library" }}
        title={section.name}
        info={topics.length > 0 && "Drag a topic to move it. Click it to open it."}
        // On a phone the count shows only when it says something new: reviews are paused.
        sub={<p className={cn("text-muted-foreground", !section.paused && "max-sm:hidden")}>{section.paused ? `${plural(notes.length, "note")} · reviews paused` : count(notes)}</p>}
      >
        {topics.length > 0 && <NewTopicButton sectionId={section.id} />}
        <SectionMenu section={section} order={all.map((s) => s.id)} topicCount={topics.length} noteCount={notes.length} archivedCount={topics.reduce((n, t) => n + t.archived, 0)} />
      </Head>

      {topics.length === 0 ? (
        // What a topic is: behind the "i" in the pop-up this opens.
        <div className="justify-self-start">
          <NewTopicButton sectionId={section.id} main />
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

/** The top of a section or topic: the way back, its name, and what you can do here. */
function Head({ back, title, info, sub, children }: { back: { href: string; label: string }; title: string; info?: React.ReactNode; sub: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <QuietButton href={back.href}>
        <ChevronLeft className="size-4" /> {back.label}
      </QuietButton>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center">
          <PageTitle className="min-w-0 truncate">{title}</PageTitle>
          {/* The map is for laptops; on a phone it's a plain list, which explains itself. */}
          {info && (
            <Info about="this map" className="max-sm:hidden">
              {info}
            </Info>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-4">{children}</div>
      </div>
      {sub}
    </div>
  )
}

/** One topic opened from the map: its notes, grouped by subtopic. */
function TopicPage({ sectionId, sectionName, topic, subtopics, notes }: { sectionId: string; sectionName: string; topic: TreeTopic; subtopics: TreeTopic[]; notes: TreeTopic["notes"] }) {
  const groups = [...subtopics.map((s) => ({ topic: s, title: s.name })), ...(topic.notes.length || !subtopics.length ? [{ topic, title: subtopics.length ? "Other notes" : null }] : [])]
  return (
    <div className="mx-auto grid w-full max-w-read grid-cols-[minmax(0,1fr)] gap-12 sm:gap-9">
      <Head back={{ href: `/s/${sectionId}`, label: `${sectionName} map` }} title={topic.name} sub={<p className="hidden text-muted-foreground sm:block">{count(notes)}</p>}>
        <QuietButton href={`/new?topic=${topic.id}`}>
          <Plus className="size-4" /> New note
        </QuietButton>
        <FolderMenu sectionId={sectionId} topic={topic} depth={0} noteCount={notes.length} archivedCount={[topic, ...subtopics].reduce((n, t) => n + t.archived, 0)} hasSubtopics={subtopics.length > 0} shown />
      </Head>

      {groups.map(({ topic: g, title }) => (
        <section key={g.id} className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-1">
          {title && (
            <div className="group flex items-center gap-2">
              <h2 className="type-heading text-muted-foreground">{title}</h2>
              {g.id !== topic.id && <FolderMenu sectionId={sectionId} topic={g} depth={1} noteCount={g.notes.length} archivedCount={g.archived} hasSubtopics={false} />}
            </div>
          )}
          {g.notes.length === 0 ? (
            <QuietButton href={`/new?topic=${g.id}`}>
              <Plus className="size-4" /> New note
            </QuietButton>
          ) : (
            <ul className={cn("grid grid-cols-[minmax(0,1fr)] divide-y", !title && "border-y")}>
              {g.notes.map((n) => (
                <li key={n.id} className="group flex items-center gap-2">
                  <Link href={`/n/${n.id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-4 py-2">
                    <span className="min-w-0 flex-1 truncate">{n.title}</span>
                    {n.weak && <span className="shrink-0 text-sm text-muted-foreground">weak</span>}
                    {n.due && (
                      <span className="relative shrink-0 px-3.5 py-1 text-sm">
                        due
                        <Circle className="inset-0 size-full" />
                      </span>
                    )}
                  </Link>
                  <NoteRowMenu noteId={n.id} title={n.title} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
