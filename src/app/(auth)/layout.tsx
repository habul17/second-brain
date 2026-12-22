import { redirect } from "next/navigation"
import { OpenScreen } from "@/components/kit"
import { getUser } from "@/server/session"

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // A guest (or demo) may sign in or sign up: that keeps a guest's notes (keepGuestNotes).
  const user = await getUser()
  if (user && !user.isAnonymous) redirect("/")
  return <OpenScreen>{children}</OpenScreen>
}
