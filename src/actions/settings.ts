"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { createApiKey, revokeApiKey } from "@/server/api-keys"
import { removeSubscription, saveSubscription, sendToUser } from "@/server/push"
import { requireUser } from "@/server/session"
import { isValidTimeZone, updateSettings } from "@/server/settings"

/** The browser tells us its time zone, so "today", streaks and reminders follow the user's clock. */
export async function syncTimezoneAction(timeZone: string) {
  const user = await requireUser()
  if (!(await isValidTimeZone(timeZone))) return
  await updateSettings(user.id, { timezone: timeZone })
}

/** Returns the full key. It is shown once and never stored. */
export async function createApiKeyAction(name: string) {
  const user = await requireUser()
  const { key } = await createApiKey(user.id, z.string().trim().min(1).max(60).parse(name))
  revalidatePath("/settings")
  return key
}

export async function revokeApiKeyAction(id: string) {
  const user = await requireUser()
  await revokeApiKey(user.id, z.uuid().parse(id))
  revalidatePath("/settings")
}

export async function setDailyMinutesAction(minutes: number) {
  const user = await requireUser()
  await updateSettings(user.id, { dailyMinutes: z.number().int().min(5).max(60).parse(minutes) })
  revalidatePath("/", "layout")
}

/** The browsers' own push services (Chrome, Edge, Firefox, Safari), so our server never calls an address someone made up. */
const PUSH_HOST = /^(?:(?:android|fcm)\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)+(?:notify\.windows|push\.apple)\.com)$/

const pushSubscription = z.object({
  endpoint: z.url({ protocol: /^https$/, hostname: PUSH_HOST }).max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
})

const reminderTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

export async function enableRemindersAction(sub: z.input<typeof pushSubscription>, time: string) {
  const user = await requireUser()
  await saveSubscription(user.id, pushSubscription.parse(sub))
  await updateSettings(user.id, { remindersEnabled: true, reminderTime: reminderTime.parse(time) })
  revalidatePath("/settings")
}

/** Reminders are on for the account and allowed in this browser: this device gets them too (see keepDevice). */
export async function rememberDeviceAction(sub: z.input<typeof pushSubscription>) {
  const user = await requireUser()
  await saveSubscription(user.id, pushSubscription.parse(sub))
}

/** Logging out: this device stops getting the account's reminders. Its other devices keep theirs. */
export async function forgetDeviceAction(endpoint: string) {
  const user = await requireUser()
  await removeSubscription(user.id, z.string().max(1000).parse(endpoint))
}

export async function disableRemindersAction() {
  const user = await requireUser()
  await updateSettings(user.id, { remindersEnabled: false })
  revalidatePath("/settings")
}

export async function setReminderTimeAction(time: string) {
  const user = await requireUser()
  // A new time today means today's reminder can still come.
  await updateSettings(user.id, { reminderTime: reminderTime.parse(time), lastRemindedOn: null })
  revalidatePath("/settings")
}

export async function sendTestPushAction() {
  const user = await requireUser()
  const sent = await sendToUser(user.id, { title: "Second Brain", body: "Reminders work. See you at review time.", url: "/" })
  return sent
}
