import { forgetDeviceAction, rememberDeviceAction } from "@/actions/settings"

/** Whether asking about reminders makes sense here: this browser can send them, and they aren't blocked. */
export function canRemind() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && Notification.permission !== "denied"
}

/** Asks to send notifications, then subscribes this browser to push. Null when blocked, unsupported or stuck. */
export async function subscribePush(): Promise<PushSubscriptionJSON | null> {
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return null
  const permission = await Notification.requestPermission()
  if (permission !== "granted") return null
  const reg = await navigator.serviceWorker.register("/sw.js")
  await navigator.serviceWorker.ready
  // Some browsers (e.g. Brave with push off) never answer; don't spin forever.
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 15_000))
  const sub = await Promise.race([
    reg.pushManager.getSubscription().then(
      (existing) => existing ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) }),
    ),
    timeout,
  ])
  return sub.toJSON()
}

/** Who this device was last put on the reminder list for, and its push address then. */
const LISTED = "reminders-for"

/**
 * Reminders are on for this account and already allowed in this browser: makes sure this device gets them.
 * After logging in again, or when the browser's push address changed. Never asks anything.
 */
export async function keepDevice(userId: string) {
  if (!canRemind() || Notification.permission !== "granted") return
  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) }))
  const listed = `${userId} ${sub.endpoint}`
  if (localStorage.getItem(LISTED) === listed) return
  await rememberDeviceAction(sub.toJSON() as Parameters<typeof rememberDeviceAction>[0])
  localStorage.setItem(LISTED, listed)
}

/** Logging out: this device stops getting the account's reminders. */
export async function dropDevice() {
  localStorage.removeItem(LISTED)
  const reg = await navigator.serviceWorker?.getRegistration()
  const sub = await reg?.pushManager?.getSubscription()
  if (sub) await forgetDeviceAction(sub.endpoint)
}

/** VAPID public key (base64url) → bytes, as the Push API wants it. */
function keyBytes(base64url: string) {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}
