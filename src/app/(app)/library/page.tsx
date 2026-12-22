import Link from "next/link"
import { Archive } from "lucide-react"
import { cn } from "cn"
import { BrainMap, ComingUp } from "@/components/home/maps"
import { NewSectionButton } from "@/components/home/new-section-button"
import { MockSheet, WeakSheet } from "@/components/home/practice-sheets"
import { WithInfo } from "@/components/info"
import { Chevron, PageTitle, Row, Rows, SectionHeading } from "@/components/kit"
import { LibraryTree } from "@/components/pages/library-tree"
import { Circle } from "@/components/scribbles"
import { isOwner } from "@/server/owner"
import { listLibrary } from "@/server/pages"
import { listSectionsWithCounts } from "@/server/sections"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"
import { comingUp, weakSpots } from "@/server/stats"

export const metadata = { title: "Library" }

// The weak-spot cloud: the more a note slips, the bigger it is written.
const cloudSizes = ["text-3xl sm:text-4xl", "text-2xl sm:text-3xl", "text-2xl", "text-xl sm:text-2xl", "text-lg sm:text-xl", "text-base sm:text-lg"]

/** Library: everything you've saved. Sections, weak spots, what's coming up, practice, and the archive. Moved off Home (16 Dec plan). */
export default async function LibraryPage({ searchParams }: PageProps<"/library">) {
  const user = await requireUser()
  // Everyone but the owner gets the simple Library: folders and pages.
  if (!isOwner(user.id)) return <LibraryTree {...await listLibrary(user.id)} />
  const settings = await pageSettings(user.id)
  const [sections, weak, week, params] = await Promise.all([listSectionsWithCounts(user.id), weakSpots(user.id, 30), comingUp(user.id, settings.timezone), searchParams])
  const totalNotes = sections.reduce((sum, s) => sum + s.noteCount, 0)

  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)] gap-20 pb-6">
      <PageTitle>Library</PageTitle>

      <section aria-labelledby="sections" className="-mt-8">
        <div className="flex items-center justify-between gap-4">
          <SectionHeading id="sections">Sections</SectionHeading>
          <NewSectionButton />
        </div>
        <BrainMap sections={sections} />
      </section>

      {weak.length > 0 && (
        <section aria-labelledby="weak">
          <WithInfo about="weak spots" info="Bigger words slip more. A circle means you forgot it twice or more.">
            <SectionHeading id="weak">Weak spots</SectionHeading>
          </WithInfo>
          <ul className="mt-8 flex flex-wrap items-baseline gap-x-10 gap-y-5">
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
          <div className="mt-8">
            <WeakSheet notes={weak} startOpen={params.open === "weak"} />
          </div>
        </section>
      )}

      {totalNotes > 0 && (
        <section aria-labelledby="coming">
          <WithInfo about="what's coming up" info="Your reviews for the next 7 days. A bigger dot means more reviews.">
            <SectionHeading id="coming">Coming up</SectionHeading>
          </WithInfo>
          <ComingUp days={week} />
        </section>
      )}

      <nav aria-label="More">
        <Rows framed>
          {totalNotes > 0 && <MockSheet startOpen={params.open === "mock"} tooFew={params.few === "1"} />}
          <Row icon={Archive} label="Archive" href="/archive">
            <Chevron />
          </Row>
        </Rows>
      </nav>
    </div>
  )
}
