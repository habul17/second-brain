import { ArrowRight } from "lucide-react"
import { CopyButton } from "@/components/copy-button"
import { WithInfo } from "@/components/info"
import { DoneTitle, OneThing, PageTitle, PenButton, QuietButton } from "@/components/kit"
import { HomeReview } from "@/components/review/lazy"
import { Underline } from "@/components/scribbles"
import { listApiKeys } from "@/server/api-keys"
import { minutesFor, todayCards } from "@/server/cards"
import { isOwner } from "@/server/owner"
import { buildSession, plannedMinutesDone } from "@/server/review"
import { listSectionsWithCounts } from "@/server/sections"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"
import { activity, dueSummary, today } from "@/server/stats"

export const metadata = { title: "Home" }

const DAY = 24 * 60 * 60 * 1000
/** The first day back after a break. */
const COMEBACK_MINUTES = 5
/** Less time left than one short question takes. */
const SHORTEST = 1.5

/**
 * Home: one thing to do. Today's first question, ready to answer (or "Add a note", or "All done!").
 * Weak spots, sections and coming up live in Library; your progress in You.
 */
export default async function HomePage() {
  const user = await requireUser()
  const settings = await pageSettings(user.id)
  // Everyone but the owner: pages first; once pages have cards, today's review.
  if (!isOwner(user.id)) return <CardsHome {...await todayCards(user.id, settings.timezone, settings.dailyMinutes)} />
  const tz = settings.timezone
  const [sections, due, stats, now, answered] = await Promise.all([
    listSectionsWithCounts(user.id),
    dueSummary(user.id),
    activity(user.id, tz),
    today(user.id, tz),
    plannedMinutesDone(user.id, tz),
  ])
  const totalNotes = sections.reduce((sum, s) => sum + s.noteCount, 0)

  if (totalNotes === 0) {
    // Only a new account needs to know whether Claude is connected yet.
    const connected = (await listApiKeys(user.id)).some((k) => k.lastUsedAt)
    return <GetStarted connected={connected} />
  }

  // Back after a break (a whole day or more with no review): "Welcome back!", never "you missed 4 days", and about 5 minutes for that day.
  const lastActive = stats.cells.filter((c) => c.n > 0 && c.day < stats.today).at(-1)?.day
  const comeback = !!lastActive && Date.parse(`${stats.today}T00:00:00Z`) - Date.parse(`${lastActive}T00:00:00Z`) >= 2 * DAY
  const welcomeBack = comeback && now.reviews === 0

  // Once today's time is answered, Home stops asking until tomorrow, even if more is due (the rest spreads over the next days).
  const left = (comeback ? Math.min(COMEBACK_MINUTES, settings.dailyMinutes) : settings.dailyMinutes) - answered
  const session = await buildSession(user.id, { minutes: Math.max(left, 1), easyFirst: true })
  const more = session.items.length + session.remaining
  const doneToday = more === 0 || (answered > 0 && left < SHORTEST) || (now.reviews > 0 && now.minutes >= settings.dailyMinutes)

  const rest = (
    <OneThing className={totalNotes >= 5 ? undefined : "gap-12"}>
      {totalNotes < 5 ? (
        // A new brain: until there are 5 notes, the one thing to do is add one, so Home is never empty.
        <>
          {welcomeBack && <Title>Welcome back!</Title>}
          <PenButton main wide href="/new">
            Add a note
          </PenButton>
        </>
      ) : (
        <>
          <DoneTitle>All done!</DoneTitle>
          {due.tomorrow > 0 && <p className="text-muted-foreground">Next review: tomorrow.</p>}
          {/* Only when notes are left over from missed days. Never pulls future days in. */}
          {more > 0 && (
            <QuietButton strong href="/review?go=5">
              Keep going · 5 more min <ArrowRight className="size-4" />
            </QuietButton>
          )}
        </>
      )}
    </OneThing>
  )
  return <HomeReview session={doneToday ? { ...session, items: [] } : session} welcomeBack={welcomeBack} rest={rest} />
}

/**
 * Home for everyone but the owner: one thing to do. Today's review when cards are due; "All done!" once today's
 * round is answered (the rest waits, or "Keep going"); New page before there are any cards.
 */
function CardsHome({ hasCards, more, round, tomorrow }: Awaited<ReturnType<typeof todayCards>>) {
  return (
    <OneThing>
      {round > 0 ? (
        <PenButton main wide href="/review">
          <span>
            Review {round} {round === 1 ? "card" : "cards"} <span className="text-muted-foreground">· {minutesFor(round)} min</span>
          </span>
        </PenButton>
      ) : hasCards ? (
        <>
          <DoneTitle>All done!</DoneTitle>
          {tomorrow > 0 && <p className="text-muted-foreground">Next review: tomorrow.</p>}
          {more > 0 && (
            <QuietButton strong href="/review?more">
              Keep going · {more} more <ArrowRight className="size-4" />
            </QuietButton>
          )}
          {/* The next thing to do: write something new. */}
          <PenButton main wide href="/new" className="mt-10">
            New page
          </PenButton>
        </>
      ) : (
        <PenButton main wide href="/new">
          New page
        </PenButton>
      )}
    </OneThing>
  )
}

function Title({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid justify-items-start gap-1">
      <PageTitle>{children}</PageTitle>
      <Underline className="w-40 text-muted-foreground" />
    </div>
  )
}

const prompt = "Teach me Two Pointers. When I understand it, save it to Second Brain."

/** For a new account with no notes: connect Claude, then a first prompt to paste. Gone after the first note. */
function GetStarted({ connected }: { connected: boolean }) {
  return (
    <OneThing className="gap-6">
      {connected ? (
        <Title>Paste this into Claude</Title>
      ) : (
        <WithInfo about="connecting Claude" info="Claude teaches you, and saves each idea here once you understand it.">
          <Title>Connect Claude</Title>
        </WithInfo>
      )}
      {connected ? (
        <>
          <code className="rounded-lg border bg-card px-4 py-3 font-mono text-sm leading-relaxed">{prompt}</code>
          <CopyButton text={prompt} main wide />
        </>
      ) : (
        <PenButton main wide href="/settings?open=claude">
          Connect Claude
        </PenButton>
      )}
    </OneThing>
  )
}
