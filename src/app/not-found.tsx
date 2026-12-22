import { OpenScreen, PageTitle, PenButton } from "@/components/kit"

export const metadata = { title: "Not found" }

/** Any address that isn't a page: one line and one way back. */
export default function NotFound() {
  return (
    <OpenScreen>
      <div className="mx-auto grid w-full max-w-md gap-10">
        <PageTitle>Page not found</PageTitle>
        <PenButton main wide href="/">
          Home
        </PenButton>
      </div>
    </OpenScreen>
  )
}
