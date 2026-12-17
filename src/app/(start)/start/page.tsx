import { redirect } from "next/navigation"
import { ReducedMotion } from "@/components/motion-config"
import { StartFlow } from "@/components/start/start-flow"
import { socialProviders } from "@/lib/auth"
import { getUser } from "@/server/session"

export const metadata = { title: "Start" }

/**
 * The first 2 minutes: read a tiny note, say it back, rate it, and only then keep your progress.
 * `?step=remind` is where Google or GitHub sign-in comes back to, to finish.
 */
export default async function StartPage({ searchParams }: PageProps<"/start">) {
  const [user, { step }] = await Promise.all([getUser(), searchParams])
  const resume = step === "remind"
  if (user && !resume) redirect("/")
  if (!user && resume) redirect("/start")
  return (
    <ReducedMotion>
      <StartFlow providers={socialProviders} resume={resume} />
    </ReducedMotion>
  )
}
