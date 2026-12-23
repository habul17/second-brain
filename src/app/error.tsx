"use client"

import { OpenScreen, PageTitle, PenButton } from "@/components/kit"

/** Everything outside the app's own screens, and the app's layout itself (it reads your settings). */
export default function RootError({ retry }: { retry: () => void }) {
  return (
    <OpenScreen>
      <div className="mx-auto grid w-full max-w-md gap-10">
        <PageTitle>This didn&apos;t open</PageTitle>
        <PenButton main wide onClick={() => retry()}>
          Try again
        </PenButton>
      </div>
    </OpenScreen>
  )
}
