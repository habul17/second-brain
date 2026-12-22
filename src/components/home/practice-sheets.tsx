"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, MessagesSquare } from "lucide-react"
import { Chevron, PenButton, Row } from "@/components/kit"
import { PickGroup, PickRow, PickSheet } from "@/components/pick-sheet"

/** Opens on its own when Home is reached as /?open=…; closing drops that from the address. */
function useSheet(startOpen: boolean) {
  const router = useRouter()
  const [open, setOpen] = useState(startOpen)
  function onOpenChange(next: boolean) {
    setOpen(next)
    if (!next && startOpen) router.replace("/", { scroll: false })
  }
  return { open, onOpenChange }
}

/** The "Mock interview" row in Library, and the rounds it offers. */
export function MockSheet({ startOpen, tooFew }: { startOpen: boolean; tooFew: boolean }) {
  return (
    <PickSheet
      {...useSheet(startOpen)}
      title="Mock interview"
      description="Pick a quick round or a full interview."
      trigger={
        <Row icon={MessagesSquare} label="Mock interview">
          <Chevron />
        </Row>
      }
    >
      {tooFew && <p className="px-4 pb-2 text-muted-foreground">Not enough notes for that yet. Add a few more first.</p>}
      <PickRow href="/mock?go=quick" name="Quick round" detail="5 questions" value="10 min" />
      <PickRow href="/mock?go=full" name="Full interview" detail="1 problem, then 4 questions" value="40 min" />
    </PickSheet>
  )
}

interface WeakNote {
  id: string
  title: string
  sectionName: string
  reason: string
}

/** "Practice weak spots" in Library: the notes you keep forgetting, and one button to practice them. */
export function WeakSheet({ notes, startOpen }: { notes: WeakNote[]; startOpen: boolean }) {
  const sections = [...new Set(notes.map((n) => n.sectionName))]
  const practice = notes.slice(0, 10)
  return (
    <PickSheet
      {...useSheet(startOpen)}
      title={
        <>
          Weak spots<span className="ml-2 text-muted-foreground tabular-nums">{notes.length}</span>
        </>
      }
      description="Notes you keep forgetting, by section."
      trigger={
        <PenButton>
          Practice weak spots <ArrowRight className="size-4" />
        </PenButton>
      }
    >
      <div className="grid max-h-[55svh] grid-cols-[minmax(0,1fr)] overflow-y-auto">
        {sections.map((section) => (
          <div key={section} className="grid grid-cols-[minmax(0,1fr)]">
            <PickGroup>{section}</PickGroup>
            {notes
              .filter((n) => n.sectionName === section)
              .map((n) => (
                <PickRow key={n.id} href={`/n/${n.id}`} name={n.title} value={n.reason.replace(/^Forgot (\d+) times$/, "Forgot $1×")} />
              ))}
          </div>
        ))}
      </div>
      <div className="px-4 pt-4 pb-2">
        <PenButton main wide href={`/practice?notes=${practice.map((n) => n.id).join(",")}`}>
          {practice.length === notes.length ? `Practice all ${notes.length}` : `Practice ${practice.length}`}
        </PenButton>
      </div>
    </PickSheet>
  )
}
