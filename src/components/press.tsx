"use client"

import { motion } from "motion/react"

/** Shrinks a little while pressed: instant feedback on a tap. */
export function Press({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div whileTap={{ scale: 0.98 }} transition={{ type: "spring", stiffness: 500, damping: 30 }} className={className}>
      {children}
    </motion.div>
  )
}
