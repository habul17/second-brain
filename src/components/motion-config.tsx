"use client"

import { MotionConfig } from "motion/react"

/** Every animation in the app steps aside when the device asks for less motion. */
export function ReducedMotion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>
}
