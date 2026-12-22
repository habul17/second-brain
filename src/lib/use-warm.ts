"use client"

import { useEffect } from "react"

/**
 * Loads a heavy part quietly once the page has been on screen for a moment, so it opens at once when you reach for it.
 * Skipped when the phone is saving data. `load` must be a function that never changes (declared outside the component).
 */
export function useWarm(load: () => Promise<unknown>, on = true) {
  useEffect(() => {
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (!on || saving) return
    const id = setTimeout(() => void load().catch(() => {}), 2000)
    return () => clearTimeout(id)
  }, [load, on])
}
