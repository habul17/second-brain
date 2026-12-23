"use client"

import { PageTitle, PenButton, QuietButton } from "@/components/kit"

/** Something broke while opening a screen: one line, try again, and a way Home. The top bar and tabs stay. */
export default function AppError({ retry }: { retry: () => void }) {
  return (
    <div className="mx-auto grid w-full max-w-md gap-10 pt-[8vh]">
      <PageTitle>This didn&apos;t open</PageTitle>
      <div className="grid gap-2">
        <PenButton main wide onClick={() => retry()}>
          Try again
        </PenButton>
        <QuietButton href="/" className="mx-auto">
          Home
        </QuietButton>
      </div>
    </div>
  )
}
