import "server-only"
import { redirect } from "next/navigation"
import { getUser } from "@/server/session"

/**
 * Who opens Log in or Sign up: a guest from the first 2 minutes, someone in the demo, or nobody signed in.
 * Already logged in: on to where they were going. (Not in the layout: a password reset link must open for them too.)
 */
export async function visitor(next: string) {
  const user = await getUser()
  if (user && !user.isAnonymous) redirect(next)
  if (!user?.isAnonymous) return null
  return user.name === "Guest" ? ("guest" as const) : ("demo" as const)
}
