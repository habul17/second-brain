import "server-only"
import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { isOwner } from "@/server/owner"

/** The signed-in user, or null. Deduped per request. */
export const getUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
})

/** The signed-in user. Sends visitors to the login page. */
export async function requireUser() {
  const user = await getUser()
  if (!user) redirect("/login")
  return user
}

/**
 * For the writer's own calls. It never renews the login cookie: a cookie set in an action makes Next draw the screen again,
 * and that closes the writer of a new page (its address is already /p/…).
 */
export async function requireWriter() {
  const session = await auth.api.getSession({ headers: await headers(), query: { disableRefresh: true } })
  if (!session) redirect("/login")
  return session.user
}

/** For the owner's own screens and actions (notes, topics, running code). Everyone else goes to their Library. */
export async function requireOwner() {
  const user = await requireUser()
  if (!isOwner(user.id)) redirect("/library")
  return user
}
