"use client"

import { useState, useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { toast } from "sonner"
import { Row } from "@/components/kit"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { authClient } from "@/lib/auth-client"
import { dropDevice } from "@/lib/push-client"

const noop = () => () => {}

export function ThemeRow() {
  const { theme, setTheme } = useTheme()
  // The saved theme is only known in the browser.
  const mounted = useSyncExternalStore(noop, () => true, () => false)
  return (
    <Row label="Theme">
      {/* Until then an empty box as tall as the menu, so the rows below don't jump. */}
      {!mounted && <span className="h-11" />}
      {mounted && (
        <Select value={theme ?? "system"} onValueChange={setTheme}>
          <SelectTrigger aria-label="Theme">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="end">
            <SelectItem value="system">Auto</SelectItem>
            <SelectItem value="light">Light</SelectItem>
            <SelectItem value="dark">Dark</SelectItem>
          </SelectContent>
        </Select>
      )}
    </Row>
  )
}

export function LogOutRow() {
  const [busy, setBusy] = useState(false)
  return (
    <Row
      label={busy ? "Logging out…" : "Log out"}
      quiet
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        // First, while the server still knows who this is. Never in the way of logging out.
        await dropDevice().catch(() => {})
        const res = await authClient.signOut().catch(() => null)
        if (!res || res.error) {
          setBusy(false)
          return void toast("Couldn't log out. Check your connection.")
        }
        // A full page load, so no private page stays in this tab's memory.
        window.location.replace("/login")
      }}
    />
  )
}
