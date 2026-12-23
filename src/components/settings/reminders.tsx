"use client"

import { useState, useSyncExternalStore } from "react"
import { toast } from "sonner"
import { disableRemindersAction, enableRemindersAction, sendTestPushAction, setReminderTimeAction } from "@/actions/settings"
import { Info } from "@/components/info"
import { Row, Spinner, Value } from "@/components/kit"
import { Switch } from "@/components/ui/switch"

type Support = "yes" | "ios-install" | "no" | "unknown"

function detect(): Support {
  const canPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
  if (canPush) return "yes"
  const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
  return iOS ? "ios-install" : "no"
}

const noop = () => () => {}
const isAllowed = () => "Notification" in window && Notification.permission === "granted"

/** "8:00 PM" or "20:00", the way this device writes the time (as in the field next to it). */
const shownTime = (time: string) => new Date(`2000-01-01T${time}`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })

/** VAPID public key (base64url) → bytes, as the Push API wants it. */
function keyBytes(base64url: string) {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

/** `cards`: the simple app, where reviews are cards, not notes. */
export function Reminders({ enabled: initialEnabled, time: initialTime, cards = false }: { enabled: boolean; time: string; cards?: boolean }) {
  const support = useSyncExternalStore(noop, detect, () => "unknown" as Support)
  // On for the account, but this device never allowed it (a new phone) or blocks it: it gets nothing.
  const allowed = useSyncExternalStore(noop, isAllowed, () => true)
  const [enabled, setEnabled] = useState(initialEnabled)
  const [time, setTime] = useState(initialTime)
  const [busy, setBusy] = useState(false)

  async function turnOn() {
    const permission = await Notification.requestPermission()
    if (permission !== "granted") {
      toast(permission === "denied" ? "Notifications are blocked. Allow them for this site in your browser settings." : "Not turned on. Tap it again, then Allow.")
      return
    }
    const reg = await navigator.serviceWorker.register("/sw.js")
    await navigator.serviceWorker.ready
    // Some browsers (e.g. Brave with push off) never answer; don't spin forever.
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 15_000))
    const sub = await Promise.race([
      reg.pushManager.getSubscription().then(
        (existing) =>
          existing ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) }),
      ),
      timeout,
    ])
    await enableRemindersAction(sub.toJSON() as Parameters<typeof enableRemindersAction>[0], time)
    setEnabled(true)
    toast(`Reminder set for ${shownTime(time)} every day`)
  }

  async function toggle(on: boolean) {
    setBusy(true)
    try {
      if (on) await turnOn()
      else {
        await disableRemindersAction()
        setEnabled(false)
      }
    } catch {
      toast(on ? "Couldn't turn on reminders on this device." : "Couldn't turn it off. Check your connection.")
    } finally {
      setBusy(false)
    }
  }

  if (support === "ios-install") {
    return (
      <Row label="Reminder" info={<Info about="reminders on iPhone">Tap Share, then Add to Home Screen. Open the app from there and turn this on.</Info>}>
        <Value>Add to Home Screen first</Value>
      </Row>
    )
  }
  if (support === "no") {
    return (
      <Row label="Reminder" info={<Info about="reminders">Reminders work in Chrome, Edge and Safari.</Info>}>
        <Value>Not in this browser</Value>
      </Row>
    )
  }

  return (
    <>
      <Row label="Reminder" info={<Info about="the reminder">It comes once a day, only when you have {cards ? "cards" : "notes"} due.</Info>}>
        {enabled && (
          <input
            type="time"
            step={900}
            value={time}
            aria-label="Remind me at"
            onChange={async (e) => {
              setTime(e.target.value)
              if (!/^\d\d:\d\d$/.test(e.target.value)) return
              await setReminderTimeAction(e.target.value).catch(() => {
                setTime(time)
                toast("Couldn't change the time. Check your connection.")
              })
            }}
            // Cleared: the saved time is still the one that counts, so it comes back.
            onBlur={() => !time && setTime(initialTime)}
            className="h-11 rounded-sm bg-transparent text-muted-foreground tabular-nums"
          />
        )}
        {busy ? <Spinner className="size-5 text-muted-foreground" /> : <Switch checked={enabled} onCheckedChange={toggle} aria-label="Daily reminder" />}
      </Row>
      {enabled && !allowed && <Row label="Turn on for this device too" quiet disabled={busy} onClick={() => void toggle(true)} />}
      {enabled && allowed && (
        <Row
          label="Send a test reminder"
          quiet
          onClick={async () => {
            const sent = await sendTestPushAction().catch(() => 0)
            toast(sent ? "Test sent. It should pop up in a few seconds." : "No device got it. Turn the reminder off and on again.")
          }}
        />
      )}
    </>
  )
}
