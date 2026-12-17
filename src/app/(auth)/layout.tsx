import Link from "next/link"
import { redirect } from "next/navigation"
import { Logo } from "@/components/logo"
import { getUser } from "@/server/session"

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // A guest (or demo) may sign in or sign up: that keeps a guest's notes (keepGuestNotes).
  const user = await getUser()
  if (user && !user.isAnonymous) redirect("/")
  return (
    <div className="min-h-svh px-5 pb-16 sm:px-10">
      <header className="py-7">
        <Link href="/" aria-label="Second Brain" className="inline-block rounded-sm">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto w-full max-w-[960px] pt-[6vh] lg:pt-[10vh]">{children}</main>
    </div>
  )
}
