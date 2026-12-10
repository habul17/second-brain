"use client"

import { useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { cn } from "cn"
import { Circle } from "@/components/scribbles"

interface Topic {
  id: string
  name: string
  noteCount: number
  dueCount: number
}

// The map is drawn in a 1000×600 box that scales with the page.
const W = 1000
const H = 600
const CENTRE = "centre"
// Half-sizes of the pen circles, used to start and end each line at their edge.
const SIZE = { centre: [92, 40], topic: [112, 50] } as const

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`
const detail = (t: Topic) => (t.dueCount > 0 ? `${plural(t.noteCount, "note")} · ${t.dueCount} due` : plural(t.noteCount, "note"))

// Where each circle was dragged to, kept in this browser per section.
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  window.addEventListener("storage", fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener("storage", fn)
  }
}
function read(key: string) {
  try {
    return localStorage.getItem(key) ?? ""
  } catch {
    return ""
  }
}
function parse(raw: string): Record<string, [number, number]> {
  try {
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

/** The section in the middle and a pen line out to each topic. Drag anything to move it; click a topic to open it. */
export function TopicMap({ sectionId, sectionName, topics }: { sectionId: string; sectionName: string; topics: Topic[] }) {
  const key = `sb:map:${sectionId}`
  const saved = parse(useSyncExternalStore(subscribe, () => read(key), () => ""))
  // The circle being dragged: where it is now, and where it and the pointer started.
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean; start: { px: number; py: number; x: number; y: number } } | null>(null)

  // Spread the topics around an ellipse, the first one top-left, so a new map looks balanced.
  const home = (id: string): [number, number] => {
    if (id === CENTRE) return [W / 2, H / 2]
    const i = topics.findIndex((t) => t.id === id)
    const angle = -Math.PI / 2 - Math.PI / Math.max(topics.length, 2) + (i * 2 * Math.PI) / Math.max(topics.length, 1)
    return [W / 2 + 360 * Math.cos(angle), H / 2 + 205 * Math.sin(angle)]
  }
  const at = (id: string): [number, number] => (drag?.id === id ? [drag.x, drag.y] : (saved[id] ?? home(id)))

  function down(id: string, e: React.PointerEvent) {
    if (e.button !== 0) return
    const [x, y] = at(id)
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id, x, y, moved: false, start: { px: e.clientX, py: e.clientY, x, y } })
  }
  function move(e: React.PointerEvent) {
    const box = e.currentTarget.parentElement
    if (!drag || !box) return
    const { start } = drag
    const dx = e.clientX - start.px
    const dy = e.clientY - start.py
    // A small wobble is still a click.
    if (!drag.moved && Math.hypot(dx, dy) < 5) return
    const scale = W / box.clientWidth
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
    setDrag({ ...drag, moved: true, x: clamp(start.x + dx * scale, 110, W - 110), y: clamp(start.y + dy * scale, 50, H - 50) })
  }
  function up() {
    if (drag?.moved) {
      try {
        localStorage.setItem(key, JSON.stringify({ ...saved, [drag.id]: [Math.round(drag.x), Math.round(drag.y)] }))
      } catch {}
      listeners.forEach((fn) => fn())
    }
    // Clear after the click event, so a drag doesn't also open the topic.
    setTimeout(() => setDrag(null))
  }

  // A line from the edge of one pen circle to the edge of the other, with a slight bend.
  const line = (id: string) => {
    const [ax, ay] = at(CENTRE)
    const [bx, by] = at(id)
    const a = Math.atan2(by - ay, bx - ax)
    const x1 = ax + SIZE.centre[0] * Math.cos(a)
    const y1 = ay + SIZE.centre[1] * Math.sin(a)
    const x2 = bx - SIZE.topic[0] * Math.cos(a)
    const y2 = by - SIZE.topic[1] * Math.sin(a)
    const len = Math.hypot(x2 - x1, y2 - y1) || 1
    const qx = (x1 + x2) / 2 - ((y2 - y1) / len) * 22
    const qy = (y1 + y2) / 2 + ((x2 - x1) / len) * 22
    return `M${x1} ${y1} Q ${qx} ${qy}, ${x2} ${y2}`
  }

  const place = (id: string) => {
    const [x, y] = at(id)
    return { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }
  }
  const handlers = (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => down(id, e),
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: up,
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
  })

  return (
    <>
      <div className="relative hidden aspect-[1000/600] w-full touch-none select-none sm:block">
        <svg viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden="true" className="absolute inset-0 size-full">
          {topics.map((t) => (
            <path key={t.id} d={line(t.id)} strokeLinecap="round" strokeWidth={t.dueCount > 0 ? 2.2 : 1.6} className={t.dueCount > 0 ? "stroke-mark/70" : "stroke-muted-foreground/40"} />
          ))}
        </svg>

        <div
          {...handlers(CENTRE)}
          style={place(CENTRE)}
          className={cn("absolute grid h-[68px] w-[170px] -translate-1/2 place-items-center", drag?.id === CENTRE && drag.moved ? "cursor-grabbing" : "cursor-grab")}
        >
          <Circle className="inset-0 size-full text-foreground" />
          <span className="max-w-[140px] truncate font-hand text-[34px] font-bold">{sectionName}</span>
        </div>

        {topics.map((t) => (
          <Link
            key={t.id}
            href={`/s/${sectionId}?topic=${t.id}`}
            {...handlers(t.id)}
            onClick={(e) => drag?.moved && e.preventDefault()}
            style={place(t.id)}
            className={cn(
              "group absolute grid h-[84px] w-[206px] -translate-1/2 place-items-center rounded-full text-center leading-tight",
              drag?.id === t.id && drag.moved ? "z-10 cursor-grabbing" : "cursor-grab",
            )}
          >
            <Circle className={cn("inset-0 size-full transition-colors", t.dueCount > 0 ? "text-mark" : "text-muted-foreground/50 group-hover:text-foreground")} />
            <span className="grid max-w-[170px]">
              <span className="truncate font-hand text-[30px] font-bold">{t.name}</span>
              <span className={cn("font-hand text-lg", t.dueCount > 0 ? "text-mark" : "text-muted-foreground")}>{detail(t)}</span>
            </span>
          </Link>
        ))}
      </div>
      <p className="hidden text-center font-hand text-xl text-muted-foreground sm:block">drag to move · click a topic to open it</p>

      <ul className="grid sm:hidden">
        {topics.map((t) => (
          <li key={t.id} className="border-b last:border-b-0">
            <Link href={`/s/${sectionId}?topic=${t.id}`} className="flex min-h-12 items-baseline justify-between gap-4 py-3">
              <span className="truncate font-hand text-[1.7rem] font-bold">{t.name}</span>
              <span className={cn("shrink-0 font-hand text-xl", t.dueCount > 0 ? "text-mark" : "text-muted-foreground")}>{detail(t)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
