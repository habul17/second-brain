import { Archive, ArrowRight } from "lucide-react"
import { BrainMap, ComingUp } from "@/components/home/maps"
import { NewSectionButton } from "@/components/home/new-section-button"
import { MockSheet, WeakSheet } from "@/components/home/practice-sheets"
import { WithInfo } from "@/components/info"
import { Chevron, PageTitle, PenButton, Row, Rows, SectionHeading } from "@/components/kit"
import { LibraryTree } from "@/components/pages/library-tree"
import { isOwner } from "@/server/owner"
import { listLibrary } from "@/server/pages"
import { listSectionsWithCounts } from "@/server/sections"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"
import { comingUp, weakSpots } from "@/server/stats"

export const metadata = { title: "Library" }

// The most forgotten ones only: a short list is easier to start.
const WEAK_SHOWN = 3

/** Library: everything you've saved. Sections, weak spots, what's coming up, practice, and the archive. Moved off Home (16 Dec plan). */
export default async function LibraryPage({ searchParams }: PageProps<"/library">) {
  const user = await requireUser()
  // Everyone but the owner gets the simple Library: folders and pages.
  if (!isOwner(user.id)) return <LibraryTree {...await listLibrary(user.id)} />
  const settings = await pageSettings(user.id)
  const [sections, weak, week, params] = await Promise.all([listSectionsWithCounts(user.id), weakSpots(user.id, 30), comingUp(user.id, settings.timezone), searchParams])
  const weakest = weak.slice(0, WEAK_SHOWN)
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
          <div className="flex items-center justify-between gap-4">
            <SectionHeading id="weak">Weak spots</SectionHeading>
            <WeakSheet notes={weak} trigger={weak.length > WEAK_SHOWN} startOpen={params.open === "weak"} />
          </div>
          <Rows className="mt-4">
            {weakest.map((n) => (
              <Row key={n.id} wrap label={n.title} href={`/n/${n.id}`}>
                <span className="shrink-0 text-muted-foreground">{n.lapses >= 2 ? `Forgot ${n.lapses}×` : "Hard"}</span>
              </Row>
            ))}
          </Rows>
          <PenButton className="mt-6" href={`/practice?notes=${weakest.map((n) => n.id).join(",")}`}>
            {weakest.length === 1 ? "Practice this one" : `Practice these ${weakest.length}`} <ArrowRight className="size-4" />
          </PenButton>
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
