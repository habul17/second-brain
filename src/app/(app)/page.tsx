import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { CopyButton } from "@/components/copy-button"
import { Press } from "@/components/press"
import { Rays } from "@/components/rays"
import { Outline, Underline } from "@/components/scribbles"
import { listApiKeys } from "@/server/api-keys"
import { minutesFor, todayCards } from "@/server/cards"
import { isOwner } from "@/server/owner"
import { todayPlan } from "@/server/review"
import { listSectionsWithCounts } from "@/server/sections"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"
import { activity, dueSummary, today } from "@/server/stats"

export const metadata = { title: "Home" }

/** The one main button on a screen: full width, white pen outline. */
const mainButton =
  "relative flex h-14 w-full items-center justify-center gap-1.5 rounded-lg text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-4"

const DAY = 24 * 60 * 60 * 1000

/**
 * Home: one thing to do. The review button (or "Add a note", or "All done!"), and a note you left half-way.
 * Weak spots, sections and coming up live in Library; your progress in You.
 */
export default async function HomePage() {
  const user = await requireUser()
  const settings = await pageSettings(user.id)
  // Everyone but the owner: pages first; once pages have cards, today's review.
  if (!isOwner(user.id)) return <CardsHome {...await todayCards(user.id, settings.timezone, settings.dailyMinutes)} />
  const tz = settings.timezone
  const [sections, plan, due, stats, now] = await Promise.all([
    listSectionsWithCounts(user.id),
    todayPlan(user.id, settings.dailyMinutes),
    dueSummary(user.id),
    activity(user.id, tz),
    today(user.id, tz),
  ])
  const totalNotes = sections.reduce((sum, s) => sum + s.noteCount, 0)

  if (totalNotes === 0) {
    // Only a new account needs to know whether Claude is connected yet.
    const connected = (await listApiKeys(user.id)).some((k) => k.lastUsedAt)
    return <GetStarted connected={connected} />
  }

  // Back after a break (a whole day or more with no review): "Welcome back!", never "you missed 4 days".
  const lastActive = stats.cells.filter((c) => c.n > 0 && c.day < stats.today).at(-1)?.day
  const welcomeBack = now.reviews === 0 && !!lastActive && Date.parse(`${stats.today}T00:00:00Z`) - Date.parse(`${lastActive}T00:00:00Z`) >= 2 * DAY

  // Today's time is used up: done for today, even if more is due (the rest spreads over the next days).
  const doneToday = plan.count === 0 || (now.reviews > 0 && now.minutes >= settings.dailyMinutes)

  return (
    <div className="mx-auto flex min-h-[calc(100svh-13rem)] w-full max-w-md flex-col sm:min-h-[calc(100svh-12rem)]">
      <div className="flex flex-1 flex-col justify-center gap-12">
        {!doneToday ? (
          <>
            {welcomeBack && <Title>Welcome back!</Title>}
            <Press>
              <Link href="/review" className={mainButton}>
                <Outline strong />
                Start today&apos;s review <span className="text-muted-foreground">· {plan.minutes} min</span>
              </Link>
            </Press>
          </>
        ) : totalNotes < 5 ? (
          // A new brain: until there are 5 notes, the one thing to do is add one, so Home is never empty.
          <>
            {welcomeBack && <Title>Welcome back!</Title>}
            <Press>
              <Link href="/new" className={mainButton}>
                <Outline strong />
                Add a note
              </Link>
            </Press>
          </>
        ) : (
          <div className="grid gap-3">
            <div className="flex items-center gap-2">
              <h1 className="text-[28px] leading-tight font-medium tracking-tight">All done!</h1>
              <Rays className="mb-7 h-6 w-12" />
            </div>
            {due.tomorrow > 0 && <p className="text-muted-foreground">Next review: tomorrow.</p>}
            {/* Only when notes are left over from missed days. Never pulls future days in. */}
            {plan.count > 0 && (
              <Link href="/review" className="flex h-11 w-fit items-center gap-2 text-foreground hover:underline hover:underline-offset-4">
                Keep going · 5 more min <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Home for everyone but the owner: one thing to do. Today's review when cards are due; "All done!" once today's
 * round is answered (the rest waits, or "Keep going"); New page before there are any cards.
 */
function CardsHome({ hasCards, more, round, tomorrow }: Awaited<ReturnType<typeof todayCards>>) {
  return (
    <div className="mx-auto flex min-h-[calc(100svh-13rem)] w-full max-w-md flex-col justify-center sm:min-h-[calc(100svh-12rem)]">
      {round > 0 ? (
        <Press>
          <Link href="/review" className={mainButton}>
            <Outline strong />
            Review {round} {round === 1 ? "card" : "cards"} <span className="text-muted-foreground">· {minutesFor(round)} min</span>
          </Link>
        </Press>
      ) : hasCards ? (
        <div className="grid gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-[28px] leading-tight font-medium tracking-tight">All done!</h1>
            <Rays className="mb-7 h-6 w-12" />
          </div>
          {tomorrow > 0 && <p className="text-muted-foreground">Next review: tomorrow.</p>}
          {more > 0 && (
            <Link href="/review?more" className="flex h-11 w-fit items-center gap-2 text-foreground hover:underline hover:underline-offset-4">
              Keep going · {more} more <ArrowRight className="size-4" />
            </Link>
          )}
          {/* The next thing to do: write something new. */}
          <Press className="mt-10">
            <Link href="/new" className={mainButton}>
              <Outline strong />
              New page
            </Link>
          </Press>
        </div>
      ) : (
        <Press>
          <Link href="/new" className={mainButton}>
            <Outline strong />
            New page
          </Link>
        </Press>
      )}
    </div>
  )
}

function Title({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid justify-items-start gap-1">
      <h1 className="text-[28px] leading-tight font-medium tracking-tight">{children}</h1>
      <Underline className="w-40 text-muted-foreground" />
    </div>
  )
}

const prompt = "Teach me Two Pointers. When I understand it, save it to Second Brain."

/** For a new account with no notes: connect Claude, then a first prompt to paste. Gone after the first note. */
function GetStarted({ connected }: { connected: boolean }) {
  return (
    <section aria-labelledby="start" className="mx-auto flex min-h-[calc(100svh-13rem)] w-full max-w-md flex-col justify-center gap-6">
      <Title>
        <span id="start">{connected ? "Paste this into Claude" : "Connect Claude"}</span>
      </Title>
      {connected ? (
        <>
          <code className="rounded-xl bg-secondary px-4 py-3 font-mono text-sm leading-relaxed">{prompt}</code>
          <CopyButton text={prompt} />
        </>
      ) : (
        <>
          <p className="text-muted-foreground">Claude teaches you, and saves each idea here once you understand it.</p>
          <Press>
            <Link href="/settings?open=claude" className={mainButton}>
              <Outline strong />
              Connect Claude
            </Link>
          </Press>
        </>
      )}
    </section>
  )
}
