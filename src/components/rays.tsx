// Three short pen strokes fanning up to the right of "Done!", like a sunrise (the top three of the first mock's burst).
const RAYS = ["M12 10 L9 4", "M22 8 L23 2", "M30 14 L36 9"]

/** Short pen strokes that sit right after "Done!", like a sunrise. They draw in once (not with reduced motion). */
export function Rays({ className }: { className?: string }) {
  return (
    <svg viewBox="7 0 31 16" fill="none" aria-hidden="true" className={className}>
      {RAYS.map((d, i) => (
        <path key={d} d={d} pathLength="1" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="draw text-mark" style={{ animationDelay: `${150 + i * 80}ms` }} />
      ))}
    </svg>
  )
}
