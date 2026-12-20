import Link from "next/link"
import { Outline } from "@/components/scribbles"

export const metadata = { title: "Not found" }

/** A page or link that's gone, inside the app (the top bar and tabs are already there): one line and one way back. */
export default function NotFound() {
  return (
    <div className="mx-auto grid w-full max-w-[420px] gap-10 pt-[8vh]">
      <h1 className="text-[28px] leading-tight font-medium tracking-tight">Page not found</h1>
      <Link href="/" className="relative inline-flex h-12 w-full items-center justify-center rounded-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2">
        <Outline strong />
        Home
      </Link>
    </div>
  )
}
