"use client"

import Link from "next/link"
import { useSyncExternalStore } from "react"
import { ChevronRight } from "lucide-react"
import { Outline } from "@/components/scribbles"
import { Press } from "@/components/press"
import { readingSpot } from "@/lib/reading-spot"

/**
 * "Continue reading": the note you left half-way, opened at the part you stopped.
 * The spot is kept on this device (the note page saves it); hidden when there is none.
 */
export function ContinueCard({ userId }: { userId: string }) {
  const spot = useSyncExternalStore(readingSpot.subscribe, readingSpot.get, () => null)
  if (!spot || spot.userId !== userId) return null
  return (
    <Press className="mt-12">
      <Link
        href={`/n/${spot.noteId}?part=${spot.part}`}
        className="group relative flex items-center justify-between gap-3 rounded-lg px-5 py-5 focus-visible:outline-2 focus-visible:outline-offset-4"
      >
        <Outline />
        <span className="grid min-w-0 gap-1.5">
          <span className="text-xs text-muted-foreground">Continue reading</span>
          <span className="truncate text-base font-medium">{spot.title}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
          {spot.minutesLeft} min left <ChevronRight className="size-4" />
        </span>
      </Link>
    </Press>
  )
}
