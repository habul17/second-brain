import "server-only"
import { getUser } from "@/server/session"

/** A guest from the first 2 minutes, someone in the demo, or nobody signed in. */
export async function visitor() {
  const user = await getUser()
  if (!user?.isAnonymous) return null
  return user.name === "Guest" ? ("guest" as const) : ("demo" as const)
}
