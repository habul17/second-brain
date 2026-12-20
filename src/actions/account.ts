"use server"

import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { isOwner } from "@/server/owner"
import { requireUser } from "@/server/session"

/**
 * Settings › Delete account. The password is checked, then the user and everything they made is deleted
 * (every table cascades from the user row) and the login cookies are cleared.
 */
export async function deleteAccountAction(password: string): Promise<{ error: string } | { ok: true }> {
  const user = await requireUser()
  // Only people who signed up, in the simple app: the owner's account is never deleted, and guests have no password.
  if (isOwner(user.id) || user.isAnonymous) return { error: "This account can't be deleted here." }
  if (!password) return { error: "Type your password." }
  try {
    await auth.api.deleteUser({ body: { password }, headers: await headers() })
  } catch (e) {
    const code = (e as { body?: { code?: string } }).body?.code
    if (code === "INVALID_PASSWORD") return { error: "That password isn't right." }
    console.error("Delete account failed", e)
    return { error: "Couldn't delete it. Try again." }
  }
  return { ok: true }
}
