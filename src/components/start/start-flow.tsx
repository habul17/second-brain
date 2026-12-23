"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { enableRemindersAction } from "@/actions/settings"
import { claimStartAction } from "@/actions/start"
import { IconButton, InkLine, PageTitle, PenButton, QuietButton } from "@/components/kit"
import { RatingButtons } from "@/components/review/parts"
import { authClient } from "@/lib/auth-client"
import { canRemind, subscribePush } from "@/lib/push-client"
import { isScreenKey } from "@/lib/screen-key"
import { START_PAGE } from "@/lib/start-notes"

// No welcome screen: the landing page's Start already said what this is, so it opens on the page to read.
const STEPS = ["read", "card", "save", "remind"] as const
type Step = (typeof STEPS)[number]
type Rating = 1 | 2 | 3

/** What to save once they sign in (Google and GitHub leave the page, so it waits here). */
const KEY = "sb:start"

/** What the server answers when this visitor is a guest already. */
const ALREADY_GUEST = "ANONYMOUS_USERS_CANNOT_SIGN_IN_AGAIN_ANONYMOUSLY"

/** Same words as the daily review. */
const LABELS: [string, string, string] = ["Forgot", "Shaky", "Got it"]

/** The first 2 minutes: value first (a tiny page and its card, like the daily review), sign-in only after. */
export function StartFlow({ providers, resume }: { providers: { google: boolean; github: boolean }; resume: boolean }) {
  const router = useRouter()
  const [i, setI] = useState(resume ? STEPS.indexOf("remind") : 0)
  const [shown, setShown] = useState(false)
  const [rating, setRating] = useState<Rating | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const claimed = useRef(false)
  /** The save after Google or GitHub sign-in; Home waits for it, so it shows the new card. */
  const claiming = useRef<Promise<unknown> | null>(null)
  const step: Step = STEPS[i]
  const go = (s: Step) => setI(STEPS.indexOf(s))

  // On the card, Space or Enter shows the answer (as in the daily review).
  useEffect(() => {
    if (step !== "card" || shown) return
    function onKey(e: KeyboardEvent) {
      if ((e.key !== " " && e.key !== "Enter") || !isScreenKey(e)) return
      e.preventDefault()
      setShown(true)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [step, shown])

  // Back from Google or GitHub: save what they did before they left.
  useEffect(() => {
    if (!resume || claimed.current) return
    claimed.current = true
    let saved: { rating: Rating } | null = null
    try {
      saved = JSON.parse(localStorage.getItem(KEY) ?? "null")
    } catch {}
    if (saved) claiming.current = claimStartAction(saved).then(() => localStorage.removeItem(KEY))
    // Reminders can't work in this browser (an iPhone before Add to Home Screen, or blocked): don't ask.
    if (!canRemind()) void remind(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resume])

  async function keepAsGuest() {
    if (!rating) return
    setBusy(true)
    setError("")
    try {
      const res = await authClient.signIn.anonymous()
      // Already a guest: an earlier try got this far, so only the saving is left.
      if (res.error && res.error.code !== ALREADY_GUEST) {
        setBusy(false)
        return setError("Couldn't save that. Try again in a minute.")
      }
      await claimStartAction({ rating })
    } catch {
      setBusy(false)
      return setError("Couldn't save that. Check your connection.")
    }
    if (!canRemind()) return void remind(null)
    setBusy(false)
    // Signed in now: mark the URL, so a refresh lands back here and not on Home.
    router.replace("/start?step=remind")
    go("remind")
  }

  async function signIn(provider: "google" | "github") {
    if (!rating) return
    setBusy(true)
    try {
      localStorage.setItem(KEY, JSON.stringify({ rating }))
    } catch {}
    const res = await authClient.signIn.social({ provider, callbackURL: "/start?step=remind" }).catch(() => null)
    if (res && !res.error) return
    setBusy(false)
    setError("Couldn't reach the sign-in page. Check your connection.")
  }

  function rate(r: Rating) {
    setRating(r)
    go("save")
  }

  async function remind(time: string | null) {
    if (time) {
      setBusy(true)
      try {
        const sub = await subscribePush()
        if (sub) await enableRemindersAction(sub as Parameters<typeof enableRemindersAction>[0], time)
        else toast("Reminder not set. You can turn it on in Settings.")
      } catch {
        toast("Reminder not set. You can turn it on in Settings.")
      }
    }
    // Home is the finish line: it says "All done!" (one less tap than a Done screen first).
    setBusy(true)
    await claiming.current?.catch(() => {})
    router.replace("/")
    router.refresh()
  }

  const screens: Record<Step, { body: ReactNode; foot: ReactNode }> = {
    read: {
      body: (
        <div className="grid gap-6">
          <PageTitle>{START_PAGE.title}</PageTitle>
          <ul className="grid gap-3 text-lg leading-relaxed [&>li]:relative [&>li]:pl-5 [&>li]:before:absolute [&>li]:before:left-0 [&>li]:before:text-muted-foreground [&>li]:before:content-['–']">
            {START_PAGE.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      ),
      foot: (
        <PenButton main wide onClick={() => go("card")}>
          Next
        </PenButton>
      ),
    },
    // The card, as in the daily review: the question, then the answer under a line, then how it went.
    card: {
      body: (
        <div className="grid gap-7">
          <PageTitle>{START_PAGE.question}</PageTitle>
          {shown && (
            <p className="enter-up border-t pt-7 text-lg leading-relaxed">{START_PAGE.answer}</p>
          )}
        </div>
      ),
      foot: shown ? (
        <RatingButtons labels={LABELS} suggested={3} onRate={rate} />
      ) : (
        <PenButton main wide onClick={() => setShown(true)}>
          Show answer
        </PenButton>
      ),
    },
    save: {
      body: <PageTitle>Nice! Keep your progress.</PageTitle>,
      foot: (
        <>
          {providers.google || providers.github ? (
            <>
              <div className="grid gap-3">
                {providers.google && (
                  <PenButton wide onClick={() => signIn("google")} disabled={busy}>
                    Continue with Google
                  </PenButton>
                )}
                {providers.github && (
                  <PenButton wide onClick={() => signIn("github")} disabled={busy}>
                    Continue with GitHub
                  </PenButton>
                )}
              </div>
              <QuietButton className="mx-auto" onClick={keepAsGuest} disabled={busy}>
                Not now
              </QuietButton>
            </>
          ) : (
            <PenButton main wide onClick={keepAsGuest} disabled={busy}>
              Keep it
            </PenButton>
          )}
          {error && <p className="text-center text-sm">{error}</p>}
        </>
      ),
    },
    remind: {
      body: <PageTitle>When should we remind you?</PageTitle>,
      // Evening is already picked (white pen). Two times only: 3 choices at most with Not now.
      foot: (
        <>
          <div className="grid gap-3">
            <PenButton wide onClick={() => remind("09:00")} disabled={busy}>
              Morning
            </PenButton>
            <PenButton main wide onClick={() => remind("20:00")} disabled={busy}>
              Evening
            </PenButton>
          </div>
          <QuietButton className="mx-auto" onClick={() => remind(null)} disabled={busy}>
            Not now
          </QuietButton>
        </>
      ),
    },
  }

  // Back is there until the progress is saved; after that there's nothing to go back to. On the first step it leaves.
  const canGoBack = step !== "remind"
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col overflow-x-clip px-6 pt-4">
      {/* Back and a pen line for the steps left. No numbers. */}
      <header className="flex h-12 items-center gap-3">
        <IconButton label="Back" edge="start" onClick={() => (i === 0 ? router.push("/") : setI(i - 1))} className={cn(!canGoBack && "invisible")}>
          <ChevronLeft className="size-6" />
        </IconButton>
        <InkLine at={i / (STEPS.length - 1)} />
        <span className="w-8.5 shrink-0" />
      </header>

      {/* key: each step comes in from the side. The first one is just there, so the page opens at once. */}
      <div key={step} className={cn("flex flex-1 flex-col", i > 0 && "enter-side")}>
        <main className="flex flex-1 flex-col pt-12 pb-10">{screens[step].body}</main>
        <div className="mb-[max(1.5rem,env(safe-area-inset-bottom))] grid gap-2">{screens[step].foot}</div>
      </div>
    </div>
  )
}
