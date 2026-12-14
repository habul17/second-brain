import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { cn } from "cn"
import { CopyButton } from "@/components/copy-button"
import { BrainMap, ComingUp } from "@/components/home/maps"
import { NewSectionButton } from "@/components/home/new-section-button"
import { MockSheet, WeakSheet } from "@/components/home/practice-sheets"
import { Arrow, Circle, Outline, Underline } from "@/components/scribbles"
import { listApiKeys } from "@/server/api-keys"
import { todayPlan } from "@/server/review"
import { listSectionsWithCounts } from "@/server/sections"
import { requireUser } from "@/server/session"
import { getSettings } from "@/server/settings"
import { activity, comingUp, dueNotes, dueSummary, rememberedPercent, today, weakSpots } from "@/server/stats"

export const metadata = { title: "Home" }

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

// The main button, drawn with a pen (see Outline).
const pill = "group relative inline-flex h-12 w-fit items-center gap-2.5 rounded-lg px-6 font-semibold transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 active:translate-y-px"
const hand = "font-hand leading-tight"
// The weak-spot cloud: the more a note slips, the bigger it is written.
const cloudSizes = ["text-3xl sm:text-[46px]", "text-[28px] sm:text-[38px]", "text-2xl sm:text-[30px]", "text-xl sm:text-[26px]", "text-lg sm:text-[22px]", "text-base sm:text-xl"]

function Title({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <div className="w-fit">
      <h2 id={id} className="text-[28px] font-medium tracking-tight">
        {children}
      </h2>
      <Underline />
    </div>
  )
}

const twoCol = "grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_300px]"

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const user = await requireUser()
  const settings = await getSettings(user.id)
  const tz = settings.timezone
  const [sections, plan, due, stats, weak, params, now, remembered, week] = await Promise.all([
    listSectionsWithCounts(user.id),
    todayPlan(user.id, settings.dailyMinutes),
    dueSummary(user.id),
    activity(user.id, tz),
    weakSpots(user.id, 30),
    searchParams,
    today(user.id, tz),
    rememberedPercent(user.id),
    comingUp(user.id, tz),
  ])
  const list = plan.count > 0 ? await dueNotes(user.id, plan.count) : []
  const totalNotes = sections.reduce((sum, s) => sum + s.noteCount, 0)
  // Only a new account needs to know whether Claude is connected yet.
  const connected = totalNotes === 0 && (await listApiKeys(user.id)).some((k) => k.lastUsedAt)

  const date = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: tz }).format(new Date())
  // 18 weeks, one column a week (Sunday on top), ending today.
  const weekdayToday = new Date(`${stats.today}T12:00:00Z`).getUTCDay()
  const cells = stats.cells.slice(-(17 * 7 + weekdayToday + 1))
  const left = Math.max(settings.dailyMinutes - now.minutes, 0)
  const slipped = list.filter((n) => n.slipped).length

  return (
    <div className="mx-auto grid w-full max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-32 pb-6">
      {totalNotes === 0 ? (
        <GetStarted connected={connected} />
      ) : (
        <section aria-labelledby="learned" className={twoCol}>
          <div className="flex flex-col gap-6">
            <p className="text-muted-foreground">{date}</p>
            {plan.count > 0 && (
              <Link href="/review" className={cn(hand, "-mt-3 flex items-center gap-2 text-2xl sm:hidden")}>
                <Arrow className="h-6 w-11" />
                {plan.count} to review
              </Link>
            )}
            <div>
              <h1 id="learned" className="text-muted-foreground">
                Learned today
              </h1>
              <div className="w-fit">
                <p className="mt-1 text-6xl leading-none font-medium tracking-[-0.05em] tabular-nums sm:text-[92px]">{duration(now.minutes)}</p>
                <Underline thick className="h-5" />
              </div>
            </div>
            <p className="text-muted-foreground">
              {now.reviews + now.blocks > 0
                ? [...now.titles.slice(0, 2), now.blocks > 0 && plural(now.blocks, "study block"), now.reviews > 0 && plural(now.reviews, "review")].filter(Boolean).join(" · ")
                : "Nothing learned yet today."}
            </p>
            <div className="flex max-w-[560px] items-center gap-4.5">
              <div
                role="progressbar"
                aria-label="Daily goal"
                aria-valuemin={0}
                aria-valuemax={settings.dailyMinutes}
                aria-valuenow={Math.min(now.minutes, settings.dailyMinutes)}
                className="h-2 flex-1 rounded-full bg-border"
              >
                <div className="h-2 rounded-full bg-foreground" style={{ width: `${Math.min(now.minutes / settings.dailyMinutes, 1) * 100}%` }} />
              </div>
              <span className={cn(hand, "shrink-0 -rotate-4 pr-1 text-[22px] text-mark sm:text-[26px]")}>{left > 0 ? `${left} min to go!` : "goal done!"}</span>
            </div>
            {(stats.streak > 0 || remembered !== null) && (
              <div className="mt-2 flex items-center gap-14">
                {stats.streak > 0 && (
                  <div className="relative px-1">
                    <Circle />
                    <b className="block text-[28px] font-medium tabular-nums">{plural(stats.streak, "day")}</b>
                    <span className="text-muted-foreground">in a row</span>
                  </div>
                )}
                {remembered !== null && (
                  <div>
                    <b className="block text-[28px] font-medium tabular-nums">{remembered}%</b>
                    <span className="text-muted-foreground">remembered</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <aside className="flex flex-col gap-5 lg:pt-16">
            <span className={cn(hand, "text-[28px]")}>last 18 weeks</span>
            <div
              role="img"
              aria-label={`${cells.reduce((sum, c) => sum + c.n, 0)} reviews in the last 18 weeks`}
              className="grid w-fit grid-flow-col grid-rows-[repeat(7,10px)] gap-1 auto-cols-[10px]"
            >
              {cells.map((c) => (
                <span key={c.day} title={`${c.day}: ${c.n}`} className={cn("rounded-full", heat(c.n))} />
              ))}
            </div>
            <div className="mt-4 flex items-start gap-2.5 text-muted-foreground">
              <Arrow />
              <span className={cn(hand, "text-2xl")}>
                {plan.count > 0
                  ? `next up: ${plural(plan.count, "note")} to review, about ${plan.minutes} min`
                  : due.tomorrow > 0
                    ? `all done for today. ${due.tomorrow} due tomorrow`
                    : "all done for today"}
              </span>
            </div>
          </aside>
        </section>
      )}

      {list.length > 0 && (
        <section aria-labelledby="review" className={twoCol}>
          <div>
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
              <Title id="review">Today’s review</Title>
              <span className="text-muted-foreground tabular-nums">
                {plural(plan.count, "note")} · about {plan.minutes} min
              </span>
            </div>
            <ul>
              {list.slice(0, 5).map((n) => (
                <li key={n.id} className="flex items-baseline gap-4 border-b py-3.5">
                  <Link href={`/n/${n.id}`} className="min-w-0 flex-1 truncate hover:underline hover:underline-offset-4">
                    {n.title}
                  </Link>
                  {n.slipped && <span className={cn(hand, "shrink-0 text-[22px] text-mark")}>shaky last time</span>}
                  <span className="w-24 shrink-0 truncate text-right text-[13px] text-muted-foreground">{n.sectionName}</span>
                </li>
              ))}
            </ul>
            {list.length > 5 && <p className="mt-3.5 text-muted-foreground tabular-nums">+ {list.length - 5} more</p>}
          </div>
          <aside className="flex flex-col items-start gap-3.5 lg:pt-17">
            {slipped > 0 && (
              <div className="hidden sm:contents">
                <span className={cn(hand, "text-[26px] text-muted-foreground")}>
                  {slipped === 1 ? "1 of these slipped last time." : `${slipped} of these slipped last time.`}
                </span>
                <Arrow className="text-mark" />
              </div>
            )}
            <Link href="/review" className={pill}>
              <Outline strong />
              Start review <ArrowRight className="size-4" />
            </Link>
          </aside>
        </section>
      )}

      {weak.length > 0 && (
        <section aria-labelledby="weak">
          <Title id="weak">Weak spots</Title>
          <ul className="mt-10 flex max-w-[900px] flex-wrap items-baseline gap-x-11 gap-y-5.5">
            {weak.slice(0, 6).map((n, i) => (
              <li key={n.id}>
                <Link
                  href={`/n/${n.id}`}
                  title={n.reason}
                  className={cn("relative block leading-tight font-medium tracking-tight hover:underline hover:underline-offset-4", cloudSizes[i], i < 2 ? "text-foreground" : "text-muted-foreground")}
                >
                  {n.lapses >= 2 && <Circle />}
                  {n.title}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-11 flex flex-wrap items-center gap-6">
            <span className={cn(hand, "text-2xl text-muted-foreground")}>bigger = slips more. circled = forgot twice or more</span>
            <WeakSheet
              notes={weak}
              startOpen={params.open === "weak"}
              trigger={
                <button type="button" className={pill}>
                  <Outline strong />
                  Practice weak spots <ArrowRight className="size-4" />
                </button>
              }
            />
          </div>
        </section>
      )}

      <section aria-labelledby="sections">
        <div className="flex items-end justify-between gap-4">
          <Title id="sections">Sections</Title>
          <NewSectionButton />
        </div>
        <BrainMap sections={sections} />
      </section>

      {totalNotes > 0 && (
        <section aria-labelledby="coming">
          <Title id="coming">Coming up</Title>
          <ComingUp days={week} />
        </section>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-4 text-sm text-muted-foreground">
        {totalNotes > 0 ? (
          <MockSheet
            startOpen={params.open === "mock"}
            tooFew={params.few === "1"}
            trigger={
              <button type="button" className="rounded-md hover:text-foreground">
                Mock interview
              </button>
            }
          />
        ) : (
          <span />
        )}
        <span className={cn(hand, "text-[22px]")}>see you tomorrow</span>
      </footer>
    </div>
  )
}

const prompt = "Teach me Two Pointers. When I understand it, save it to Second Brain."

/** For a new account with no notes: connect Claude, then a first prompt to paste. Gone after the first note. */
function GetStarted({ connected }: { connected: boolean }) {
  return (
    <section aria-labelledby="start" className="flex max-w-[640px] flex-col gap-5">
      <p className="text-muted-foreground">{connected ? "Get started · step 2 of 2 · Claude is connected" : "Get started · step 1 of 2"}</p>
      <div className="w-fit">
        <h1 id="start" className="text-5xl leading-tight font-medium tracking-[-0.03em] sm:text-6xl">
          {connected ? "Paste this into Claude" : "Connect Claude"}
        </h1>
        <Underline thick className="h-5" />
      </div>
      {connected ? (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <code className="rounded-xl bg-muted px-4 py-3 font-mono text-sm">{prompt}</code>
            <CopyButton text={prompt} />
          </div>
          <span className={cn(hand, "text-2xl text-muted-foreground")}>swap “Two Pointers” for anything you want to learn</span>
        </>
      ) : (
        <>
          <p className="max-w-[520px] text-muted-foreground">Claude teaches you, and saves each idea here once you understand it. It takes one command in your terminal.</p>
          <Link href="/settings?open=claude" className={pill}>
            <Outline strong />
            Connect Claude <ArrowRight className="size-4" />
          </Link>
        </>
      )}
      <div className="mt-2 flex items-start gap-2.5 text-muted-foreground">
        <Arrow />
        <span className={cn(hand, "text-2xl")}>then: your first review, tomorrow</span>
      </div>
    </section>
  )
}
