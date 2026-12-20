import Link from "next/link"
import { ChevronRight, Import, Settings } from "lucide-react"
import { cn } from "cn"
import { Outline } from "@/components/scribbles"
import { cardStats } from "@/server/cards"
import { isOwner } from "@/server/owner"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"
import { activity, rememberedPercent, today } from "@/server/stats"

export const metadata = { title: "You" }

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

function duration(minutes: number) {
  const h = Math.floor(minutes / 60)
  return h ? `${h} h ${minutes % 60} min` : `${minutes} min`
}

function heat(n: number) {
  if (n === 0) return "bg-border"
  if (n < 3) return "bg-foreground/30"
  if (n < 8) return "bg-foreground/55"
  return "bg-foreground"
}

/** You: your progress, and Settings. The stats moved here from Home (16 Dec plan). */
export default async function YouPage() {
  const user = await requireUser()
  const settings = await pageSettings(user.id)
  const tz = settings.timezone
  // Everyone but the owner: progress comes from answering the cards on their pages.
  const [stats, now, remembered] = isOwner(user.id)
    ? await Promise.all([activity(user.id, tz), today(user.id, tz), rememberedPercent(user.id)])
    : await cardStats(user.id, tz).then((c) => [c, { minutes: c.minutesToday }, c.remembered] as const)
  // 18 weeks, one column a week (Sunday on top), ending today.
  const weekdayToday = new Date(`${stats.today}T12:00:00Z`).getUTCDay()
  const cells = stats.cells.slice(-(17 * 7 + weekdayToday + 1))
  // A new user would see a wall of empty dots: the grid waits until their first review is 2 weeks old.
  const first = cells.findIndex((c) => c.n > 0)
  const showWeeks = isOwner(user.id) || (first !== -1 && cells.length - first > 14)

  return (
    <div className="mx-auto grid w-full max-w-md gap-12 pb-6">
      <h1 className="text-[28px] leading-tight font-medium tracking-tight">You</h1>

      {/* A guest from the first 2 minutes: signing in keeps their notes (keepGuestNotes). */}
      {user.isAnonymous && user.name === "Guest" && (
        <Link href="/signup" className="group relative -my-4 flex h-14 items-center justify-between px-5 font-medium">
          <Outline />
          Sign in to keep your {isOwner(user.id) ? "notes" : "pages"}
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
      )}

      <section aria-labelledby="today" className="grid gap-2">
        <h2 id="today" className="text-muted-foreground">
          Learned today
        </h2>
        <p className="text-5xl leading-none font-medium tracking-[-0.04em]">{duration(now.minutes)}</p>
        <p className="mt-2 text-muted-foreground">
          {now.minutes >= settings.dailyMinutes ? "Today's goal is done." : `Goal: ${settings.dailyMinutes} min a day.`}
        </p>
      </section>

      {(stats.streak > 0 || remembered !== null) && (
        <section aria-label="Progress" className="flex gap-14">
          {stats.streak > 0 && (
            <div>
              <b className="block text-[28px] font-medium">{plural(stats.streak, "day")}</b>
              <span className="text-muted-foreground">in a row</span>
              {/* Savers: one for every 15 days in a row; a missed day uses one on its own. */}
              {"savers" in stats && stats.savers > 0 && <span className="block text-sm text-muted-foreground">{plural(stats.savers, "saver")}</span>}
            </div>
          )}
          {remembered !== null && (
            <div>
              <b className="block text-[28px] font-medium">{remembered}%</b>
              <span className="text-muted-foreground">remembered</span>
            </div>
          )}
        </section>
      )}

      {showWeeks && (
        <section aria-labelledby="weeks" className="grid gap-4">
          <h2 id="weeks" className="text-muted-foreground">
            Last 18 weeks
          </h2>
          <div
            role="img"
            aria-label={`${cells.reduce((sum, c) => sum + c.n, 0)} reviews in the last 18 weeks`}
            className="grid w-fit grid-flow-col grid-rows-[repeat(7,10px)] gap-1 auto-cols-[10px]"
          >
            {cells.map((c) => (
              <span key={c.day} title={`${c.day}: ${c.n}`} className={cn("rounded-full", heat(c.n))} />
            ))}
          </div>
        </section>
      )}

      <nav aria-label="More" className="grid divide-y border-y">
        {/* Import is for the simple app only. */}
        {!isOwner(user.id) && (
          <Link href="/import" className="flex h-14 items-center justify-between">
            <span className="flex items-center gap-3">
              <Import className="size-4 text-muted-foreground" /> Import
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        )}
        <Link href="/settings" className="flex h-14 items-center justify-between">
          <span className="flex items-center gap-3">
            <Settings className="size-4 text-muted-foreground" /> Settings
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
      </nav>
    </div>
  )
}
