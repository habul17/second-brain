import Link from "next/link"
import { Archive, ArrowRight, ChevronRight, MessagesSquare } from "lucide-react"
import { cn } from "cn"
import { BrainMap, ComingUp } from "@/components/home/maps"
import { NewSectionButton } from "@/components/home/new-section-button"
import { MockSheet, WeakSheet } from "@/components/home/practice-sheets"
import { LibraryTree } from "@/components/pages/library-tree"
import { Circle, Outline } from "@/components/scribbles"
import { isOwner } from "@/server/owner"
import { listLibrary } from "@/server/pages"
import { listSectionsWithCounts } from "@/server/sections"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"
import { comingUp, weakSpots } from "@/server/stats"

export const metadata = { title: "Library" }

// The weak-spot cloud: the more a note slips, the bigger it is written.
const cloudSizes = ["text-3xl sm:text-[40px]", "text-[26px] sm:text-[34px]", "text-2xl sm:text-[28px]", "text-xl sm:text-2xl", "text-lg sm:text-xl", "text-base sm:text-lg"]
const penButton = "group relative inline-flex h-12 w-fit items-center gap-2.5 rounded-lg px-6 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 active:translate-y-px"

function Heading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-[22px] font-medium tracking-tight">
      {children}
    </h2>
  )
}

/** Library: everything you've saved. Sections, weak spots, what's coming up, practice, and the archive. Moved off Home (16 Dec plan). */
export default async function LibraryPage({ searchParams }: PageProps<"/library">) {
  const user = await requireUser()
  // Everyone but the owner gets the simple Library: folders and pages.
  if (!isOwner(user.id)) return <LibraryTree {...await listLibrary(user.id)} />
  const settings = await pageSettings(user.id)
  const [sections, weak, week, params] = await Promise.all([listSectionsWithCounts(user.id), weakSpots(user.id, 30), comingUp(user.id, settings.timezone), searchParams])
  const totalNotes = sections.reduce((sum, s) => sum + s.noteCount, 0)

  return (
    <div className="mx-auto grid w-full max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-20 pb-6">
      <h1 className="text-[28px] leading-tight font-medium tracking-tight">Library</h1>

      <section aria-labelledby="sections" className="-mt-8">
        <div className="flex items-end justify-between gap-4">
          <Heading id="sections">Sections</Heading>
          <NewSectionButton />
        </div>
        <BrainMap sections={sections} />
      </section>

      {weak.length > 0 && (
        <section aria-labelledby="weak">
          <Heading id="weak">Weak spots</Heading>
          <ul className="mt-8 flex max-w-[900px] flex-wrap items-baseline gap-x-10 gap-y-5">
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
          <p className="mt-8 text-sm text-muted-foreground">Bigger slips more. Circled: forgot twice or more.</p>
          <div className="mt-6">
            <WeakSheet
              notes={weak}
              startOpen={params.open === "weak"}
              trigger={
                <button type="button" className={penButton}>
                  <Outline />
                  Practice weak spots <ArrowRight className="size-4" />
                </button>
              }
            />
          </div>
        </section>
      )}

      {totalNotes > 0 && (
        <section aria-labelledby="coming">
          <Heading id="coming">Coming up</Heading>
          <ComingUp days={week} />
        </section>
      )}

      <nav aria-label="More" className="grid border-t">
        {totalNotes > 0 && (
          <MockSheet
            startOpen={params.open === "mock"}
            tooFew={params.few === "1"}
            trigger={
              <button type="button" className="flex h-14 items-center justify-between border-b text-left">
                <span className="flex items-center gap-3">
                  <MessagesSquare className="size-4 text-muted-foreground" /> Mock interview
                </span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            }
          />
        )}
        <Link href="/archive" className="flex h-14 items-center justify-between border-b">
          <span className="flex items-center gap-3">
            <Archive className="size-4 text-muted-foreground" /> Archive
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
      </nav>
    </div>
  )
}
