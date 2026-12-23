"use client"

import { useSyncExternalStore } from "react"
import { useTheme } from "next-themes"

const noop = () => () => {}

/** The phone's own bar (time, battery) in the same colour as the page. The server always draws the dark one; the real theme is only known on the device. */
export function StatusBar() {
  const { resolvedTheme } = useTheme()
  const mounted = useSyncExternalStore(noop, () => true, () => false)
  return <meta name="theme-color" content={mounted && resolvedTheme === "light" ? "#ffffff" : "#161616"} />
}
