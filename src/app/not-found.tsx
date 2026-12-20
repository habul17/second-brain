import Link from "next/link"
import { Logo } from "@/components/logo"
import { Outline } from "@/components/scribbles"

export const metadata = { title: "Not found" }

/** Any address that isn't a page: one line and one way back. */
export default function NotFound() {
  return (
    <div className="min-h-svh px-6 pb-16 sm:px-10">
      <header className="py-7">
        <Link href="/" aria-label="Second Brain" className="inline-block rounded-sm">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto grid w-full max-w-[420px] gap-10 pt-[12vh]">
        <h1 className="text-[28px] leading-tight font-medium tracking-tight">Page not found</h1>
        <Link href="/" className="relative inline-flex h-12 w-full items-center justify-center rounded-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2">
          <Outline strong />
          Home
        </Link>
      </main>
    </div>
  )
}
