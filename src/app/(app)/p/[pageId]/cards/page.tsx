import { notFound } from "next/navigation"
import { z } from "zod"
import { CardsView } from "@/components/pages/cards-view"
import { listCards } from "@/server/cards"
import { getPage } from "@/server/pages"
import { requireUser } from "@/server/session"

export const metadata = { title: "Cards" }

/** A page's cards, in focus mode. ?add opens the boxes for a new card. */
export default async function CardsPage({ params, searchParams }: PageProps<"/p/[pageId]/cards">) {
  const { pageId } = await params
  if (!z.uuid().safeParse(pageId).success) notFound()
  const user = await requireUser()
  const page = await getPage(user.id, pageId)
  if (!page) notFound()
  const cards = await listCards(user.id, page.id)
  return (
    <div data-full>
      <CardsView key={page.id} page={{ id: page.id, title: page.title }} initial={cards} adding={"add" in (await searchParams)} />
    </div>
  )
}
