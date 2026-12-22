"use client"

import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react"
import { cn } from "cn"
import { IconButton } from "@/components/kit"
import { Circle } from "@/components/scribbles"
import { Mermaid } from "@/components/mermaid"
import type { Frame } from "@/db/schema"

const FRAME_MS = 3500

/** Frames that play one after another: a hand-drawn diagram with a caption under it. */
export function AnimateStep({ frames }: { frames: Frame[] }) {
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (at + 1 < frames.length) setAt(at + 1)
      else setPlaying(false)
    }, FRAME_MS)
    return () => clearTimeout(timer)
  }, [playing, at, frames.length])

  function go(i: number) {
    setPlaying(false)
    setAt(Math.min(Math.max(i, 0), frames.length - 1))
  }
  function togglePlay() {
    if (playing) return setPlaying(false)
    // Play from the start again once the last frame was reached.
    if (at === frames.length - 1) setAt(0)
    setPlaying(true)
  }

  return (
    <div className="grid min-w-0 gap-10 pt-6">
      {/* Every frame is drawn up front and stacked, so moving between them is a fade, not a reload. */}
      <div className="grid min-w-0 [&>*]:[grid-area:1/1]">
        {frames.map((f, i) => (
          <div key={i} aria-hidden={i !== at} className={cn("min-w-0 transition-opacity duration-500", i === at ? "opacity-100" : "pointer-events-none opacity-0")}>
            <Mermaid code={f.diagram} hand />
          </div>
        ))}
      </div>

      <p aria-live="polite" className="max-w-[60ch] type-reading">
        {frames[at].caption}
      </p>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="flex items-center gap-2.5">
          <IconButton label="Previous frame" onClick={() => go(at - 1)} disabled={at === 0} className="relative text-foreground">
            <Circle className="inset-0 size-full text-muted-foreground/60" />
            <ChevronLeft className="size-4" />
          </IconButton>
          <IconButton label={playing ? "Pause" : "Play"} onClick={togglePlay} className="relative size-13 text-foreground">
            <Circle className="inset-0 size-full" />
            {playing ? <Pause className="size-4" /> : <Play className="size-4 translate-x-px" />}
          </IconButton>
          <IconButton label="Next frame" onClick={() => go(at + 1)} disabled={at === frames.length - 1} className="relative text-foreground">
            <Circle className="inset-0 size-full text-muted-foreground/60" />
            <ChevronRight className="size-4" />
          </IconButton>
          <span className="ml-2 text-sm text-muted-foreground tabular-nums">
            {at + 1} of {frames.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {frames.map((_, i) => (
            <button key={i} type="button" onClick={() => go(i)} aria-label={`Frame ${i + 1}`} aria-current={i === at ? "step" : undefined} className="grid h-11 w-10 place-items-center rounded-sm">
              <svg viewBox="0 0 40 8" fill="none" aria-hidden="true" className="h-2 w-9">
                <path d="M2 4 C 12 2, 28 6, 38 4" strokeWidth={i === at ? 2.6 : 2} strokeLinecap="round" className={i <= at ? "stroke-mark" : "stroke-muted-foreground/30"} />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
