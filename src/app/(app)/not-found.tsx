import { PageTitle, PenButton } from "@/components/kit"

export const metadata = { title: "Not found" }

/** A page or link that's gone, inside the app (the top bar and tabs are already there): one line and one way back. */
export default function NotFound() {
  return (
    <div className="mx-auto grid w-full max-w-md gap-10 pt-[8vh]">
      <PageTitle>Page not found</PageTitle>
      <PenButton main wide href="/">
        Home
      </PenButton>
    </div>
  )
}
