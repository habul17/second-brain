import { ReviewSession } from "@/components/review/review-session"
import { buildSession } from "@/server/review"
import { requireUser } from "@/server/session"
import { dueSummary } from "@/server/stats"

export const metadata = { title: "Review" }

export default async function ReviewPage({ searchParams }: PageProps<"/review">) {
  const user = await requireUser()
  const round = Number((await searchParams).round) || 1
  const session = await buildSession(user.id)

  // Nothing due: the session shows "All done!" itself, so the page never swaps out mid-round when saving refreshes it.
  const tomorrow = session.items.length === 0 ? (await dueSummary(user.id)).tomorrow : 0
  return <ReviewSession key={round} round={round} session={session} mode="daily" tomorrow={tomorrow} />
}
