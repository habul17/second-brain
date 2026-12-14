import Link from "next/link"
import { cn } from "cn"

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

interface Section {
  id: string
  name: string
  noteCount: number
  dueCount: number
  paused: boolean
}

// The map is drawn in a 960×390 box and scales with the page.
const W = 960
const H = 390
const CX = W / 2
const CY = H / 2

function detail(s: Section) {
  if (s.paused) return `${plural(s.noteCount, "note")} · paused`
  return s.dueCount > 0 ? `${plural(s.noteCount, "note")} · ${s.dueCount} due` : plural(s.noteCount, "note")
}

/** "my brain" in the middle, a hand-drawn branch out to each section. A plain list on phones. */
export function BrainMap({ sections }: { sections: Section[] }) {
  // Spread the sections around an ellipse, the first one top-left, so the map stays balanced.
  const spots = sections.map((s, i) => {
    const angle = -Math.PI / 2 - Math.PI / Math.max(sections.length, 2) + (i * 2 * Math.PI) / Math.max(sections.length, 1)
    return { s, x: CX + 330 * Math.cos(angle), y: CY + 140 * Math.sin(angle) }
  })
  // A point on the way from the centre to (x, y) that sits just outside a box of half-size (w, h) around it.
  const edge = (x: number, y: number, w: number, h: number, fromCentre: boolean) => {
    const dx = x - CX
    const dy = y - CY
    const t = Math.min(w / Math.abs(dx || 1e-6), h / Math.abs(dy || 1e-6))
    const k = fromCentre ? t : 1 - t
    return [CX + dx * k, CY + dy * k] as const
  }

  return (
    <>
      <div className="relative mt-2.5 hidden aspect-[960/390] w-full max-w-[960px] sm:block">
        <svg viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden="true" className="absolute inset-0 size-full">
          {spots.map(({ s, x, y }) => {
            const [x1, y1] = edge(x, y, 64, 42, true)
            const [x2, y2] = edge(x, y, 100, 44, false)
            const mid = (x1 + x2) / 2
            return (
              <path
                key={s.id}
                d={`M${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
                strokeLinecap="round"
                className={s.dueCount > 0 && !s.paused ? "stroke-mark" : "stroke-muted-foreground/40"}
                strokeWidth={s.dueCount > 0 && !s.paused ? 2.4 : 1.6}
              />
            )
          })}
          <path d={`M${CX - 58} ${CY} C ${CX - 56} ${CY - 36}, ${CX + 60} ${CY - 38}, ${CX + 58} ${CY + 2} C ${CX + 56} ${CY + 36}, ${CX - 50} ${CY + 38}, ${CX - 56} ${CY + 4}`} className="fill-background stroke-foreground" strokeWidth="2" />
        </svg>
        <span className="absolute top-1/2 left-1/2 -translate-1/2 font-hand text-[28px]">my brain</span>
        {spots.map(({ s, x, y }) => (
          <Link
            key={s.id}
            href={`/s/${s.id}`}
            style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}
            className="group absolute w-44 -translate-x-1/2 -translate-y-1/2 rounded-md text-center"
          >
            <span className="block truncate text-2xl font-medium tracking-tight group-hover:underline group-hover:decoration-mark group-hover:underline-offset-4">{s.name}</span>
            <span className={cn("font-hand text-[21px]", s.dueCount > 0 && !s.paused ? "text-mark" : "text-muted-foreground")}>{detail(s)}</span>
          </Link>
        ))}
      </div>

      <ul className="mt-4 grid sm:hidden">
        {sections.map((s) => (
          <li key={s.id} className="border-b last:border-b-0">
            <Link href={`/s/${s.id}`} className="flex min-h-12 items-baseline justify-between gap-4 py-3">
              <span className="truncate text-lg font-medium">{s.name}</span>
              <span className={cn("shrink-0 font-hand text-xl", s.dueCount > 0 && !s.paused ? "text-mark" : "text-muted-foreground")}>{detail(s)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

/** The next 7 days on a wavy line. Bigger dot = more reviews; the busiest day is in the accent colour. */
export function ComingUp({ days }: { days: { day: string; n: number }[] }) {
  const busiest = Math.max(...days.map((d) => d.n))
  const weekday = (ymd: string) => new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`))
  const summary = days.map((d, i) => `${i === 0 ? "tomorrow" : weekday(d.day)} ${d.n}`).join(", ")
  if (busiest === 0) return <p className="mt-6 font-hand text-2xl text-muted-foreground">nothing due in the next 7 days</p>
  const points = days.map((d, i) => ({ ...d, x: 40 + i * 140, y: i % 2 ? 160 : 142 }))
  // A smooth line that passes through every day's dot.
  const line = `M10 146 ${points.map((p) => `S ${p.x - 70} ${p.y}, ${p.x} ${p.y}`).join(" ")} S 960 150, 990 148`

  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <svg viewBox="0 70 1000 160" fill="none" role="img" aria-label={`Reviews due: ${summary}`} className="mt-4 block w-full min-w-[640px]">
        <path d={line} strokeWidth="2" strokeLinecap="round" className="stroke-muted-foreground/40" />
        {points.map(({ x, y, ...d }, i) => {
          const r = d.n === 0 ? 4 : Math.min(6 + d.n * 1.1, 20)
          const top = d.n === busiest && d.n > 0
          return (
            <g key={d.day}>
              <circle cx={x} cy={y} r={r} strokeWidth="1.5" className={d.n === 0 ? "fill-background stroke-muted-foreground/40" : top ? "fill-mark stroke-mark" : "fill-foreground stroke-foreground"} />
              <text x={x} y={y - r - 10} textAnchor="middle" className={cn("font-hand text-[28px]", top ? "fill-mark" : "fill-foreground")}>
                {d.n === 0 ? "rest" : d.n}
              </text>
              <text x={x} y={y + r + 22} textAnchor="middle" className="fill-muted-foreground text-[13px]">
                {i === 0 ? "tomorrow" : weekday(d.day)}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="hidden font-hand text-2xl text-muted-foreground sm:block">bigger dot = more reviews that day</p>
    </div>
  )
}
