import { CardReview, ReviewSession } from "@/components/review/lazy"
import { cardStats, cardsFor, dueCards, folderCards, todayCards, weekRemembered } from "@/server/cards"
import { isOwner } from "@/server/owner"
import { buildSession } from "@/server/review"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"
import { dueSummary } from "@/server/stats"

export const metadata = { title: "Review" }

export default async function ReviewPage({ searchParams }: PageProps<"/review">) {
  const user = await requireUser()
  const params = await searchParams
  const round = Number(params.round) || 1

  // Everyone but the owner reviews the cards on their pages: today's round, or one more round ("Keep going").
  if (!isOwner(user.id)) {
    const { timezone: tz, dailyMinutes } = await pageSettings(user.id)
    const folder = typeof params.folder === "string" && /^[0-9a-f-]{36}$/i.test(params.folder) ? params.folder : null
    // "Review all now" on a folder: its cards not answered yet today, a round at a time.
    if (folder) {
      const perRound = cardsFor(dailyMinutes)
      const [{ items, left }, stats, week] = await Promise.all([folderCards(user.id, folder, tz, perRound), cardStats(user.id, tz), weekRemembered(user.id)])
      const progress = { streak: stats.streak, reviewedToday: stats.reviewedToday, lastSaved: stats.lastSaved, week }
      return (
        <CardReview
          key={`${folder}-${round}`}
          items={items}
          remaining={Math.min(left - items.length, perRound)}
          tomorrow={0}
          round={round}
          progress={progress}
          moreHref={`/review?folder=${folder}&round=${round + 1}`}
          emptyNote="You've gone through every card in this folder today."
        />
      )
    }
    const today = await todayCards(user.id, tz, dailyMinutes)
    const limit = "more" in params ? cardsFor(dailyMinutes) : today.round
    const [items, stats, week] = await Promise.all([limit ? dueCards(user.id, tz, limit) : [], cardStats(user.id, tz), weekRemembered(user.id)])
    // For the one quiet line on "Done!": the streak (with savers) and, from week 2, how much you remembered.
    const progress = { streak: stats.streak, reviewedToday: stats.reviewedToday, lastSaved: stats.lastSaved, week }
    return <CardReview key={round} items={items} remaining={Math.min(today.due - items.length, today.perRound)} tomorrow={today.tomorrow} round={round} progress={progress} />
  }

  // ?go=5 is "Keep going · 5 more min": a short extra round instead of the whole daily time.
  const short = params.go === "5"
  const session = await buildSession(user.id, short ? { minutes: 5 } : {})

  // Nothing due: the session shows "All done!" itself, so the page never swaps out mid-round when saving refreshes it.
  const tomorrow = session.items.length === 0 ? (await dueSummary(user.id)).tomorrow : 0
  return <ReviewSession key={round} round={round} session={session} mode="daily" tomorrow={tomorrow} moreHref={short ? `/review?go=5&round=${round + 1}` : undefined} />
}
