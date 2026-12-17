"use client"

import { motion } from "motion/react"

// Three short pen strokes fanning up to the right of "Done!", like a sunrise (the top three of the first mock's burst).
const RAYS = ["M12 10 L9 4", "M22 8 L23 2", "M30 14 L36 9"]

/** Short pen strokes that sit right after "Done!", like a sunrise. They draw in once (not with reduced motion). */
export function Rays({ className }: { className?: string }) {
  return (
    <svg viewBox="7 0 31 16" fill="none" aria-hidden="true" className={className}>
      {RAYS.map((d, i) => (
        <motion.path
          key={d}
          d={d}
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="text-mark"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.25, delay: 0.15 + i * 0.08, ease: "easeOut" }}
        />
      ))}
    </svg>
  )
}
