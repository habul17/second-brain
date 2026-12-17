"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import { ChevronLeft, Mic, Square } from "lucide-react"
import { cn } from "cn"
import { enableRemindersAction } from "@/actions/settings"
import { claimStartAction } from "@/actions/start"
import { LogoMark } from "@/components/logo"
import { Rays } from "@/components/rays"
import { Ticks } from "@/components/review/parts"
import { Circle, Outline } from "@/components/scribbles"
import { authClient } from "@/lib/auth-client"
import { matchKeyPoints, suggestRating } from "@/lib/keypoints"
import { subscribePush } from "@/lib/push-client"
import { useSpeechRecognition } from "@/lib/speech-recognition"
import { START_NOTES, type Pick } from "@/lib/start-notes"

const STEPS = ["welcome", "pick", "note", "check", "answer", "save", "remind", "done"] as const
type Step = (typeof STEPS)[number]
type Rating = 1 | 2 | 3

/** What to save once they sign in (Google and GitHub leave the page, so it waits here). */
const KEY = "sb:start"

const press = { whileTap: { scale: 0.97 }, transition: { type: "spring", stiffness: 500, damping: 30 } } as const

/** A full-width pen button. `main` gets the white pen; the rest a thin grey one. */
function Pen({ children, main, onClick, disabled }: { children: ReactNode; main?: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <motion.button
      {...press}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="group relative flex h-14 w-full items-center justify-center gap-1.5 text-base font-medium disabled:opacity-60"
    >
      <Outline strong={main} />
      {children}
    </motion.button>
  )
}

/** Plain text button: the quiet way out. */
function Quiet({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-12 w-full items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-60"
    >
      {children}
    </button>
  )
}

function Title({ children }: { children: ReactNode }) {
  return <h1 className="text-[28px] leading-tight font-medium tracking-tight text-balance">{children}</h1>
}

/** The first 2 minutes: value first (a tiny note and one check), sign-in only after. */
export function StartFlow({ providers, resume }: { providers: { google: boolean; github: boolean }; resume: boolean }) {
  const router = useRouter()
  const [i, setI] = useState(resume ? STEPS.indexOf("remind") : 0)
  const [pick, setPick] = useState<Pick>("dsa")
  const [overrides, setOverrides] = useState<Record<number, boolean>>({})
  const [rating, setRating] = useState<Rating | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const voice = useSpeechRecognition()
  const claimed = useRef(false)
  const step: Step = STEPS[i]
  const note = START_NOTES[pick]
  const go = (s: Step) => setI(STEPS.indexOf(s))

  const heard = useMemo(() => matchKeyPoints(voice.transcript, note.points), [voice.transcript, note.points])
  const ticked = heard.map((h, k) => overrides[k] ?? h)
  const score = ticked.filter(Boolean).length / note.points.length
  const touched = voice.transcript.length > 0 || Object.keys(overrides).length > 0
  const suggested = touched ? suggestRating(score) : null
  const spoken = !voice.listening && voice.transcript.length > 0

  // Back from Google or GitHub: save what they did before they left.
  useEffect(() => {
    if (!resume || claimed.current) return
    claimed.current = true
    let saved: { pick: Pick; rating: Rating; score: number | null } | null = null
    try {
      saved = JSON.parse(localStorage.getItem(KEY) ?? "null")
    } catch {}
    if (saved) claimStartAction(saved).finally(() => localStorage.removeItem(KEY))
  }, [resume])

  async function keepAsGuest() {
    if (!rating) return
    setBusy(true)
    setError("")
    const res = await authClient.signIn.anonymous()
    if (res.error) {
      setBusy(false)
      setError("Couldn't save that. Try again in a minute.")
      return
    }
    await claimStartAction({ pick, rating, score: touched ? score : null })
    setBusy(false)
    // Signed in now: mark the URL, so a refresh lands back here and not on Home.
    router.replace("/start?step=remind")
    go("remind")
  }

  async function signIn(provider: "google" | "github") {
    if (!rating) return
    setBusy(true)
    localStorage.setItem(KEY, JSON.stringify({ pick, rating, score: touched ? score : null }))
    await authClient.signIn.social({ provider, callbackURL: "/start?step=remind" })
  }

  function rate(r: Rating) {
    setRating(r)
    voice.stop()
    go("save")
  }

  async function remind(time: string | null) {
    if (time) {
      setBusy(true)
      try {
        const sub = await subscribePush()
        if (sub) await enableRemindersAction(sub as Parameters<typeof enableRemindersAction>[0], time)
      } catch {
        // Blocked or unsupported: no reminder, no guilt. It can be turned on later in Settings.
      }
      setBusy(false)
    }
    go("done")
  }

  const screens: Record<Step, { body: ReactNode; foot: ReactNode }> = {
    welcome: {
      body: (
        <div className="grid gap-8">
          <LogoMark className="h-6 w-20 text-foreground/80" />
          <Title>Say what you learn, clearly.</Title>
        </div>
      ),
      foot: (
        <>
          <Pen main onClick={() => go("pick")}>
            Start <span className="text-muted-foreground">· 1 min</span>
          </Pen>
          <Quiet onClick={() => router.push("/login")}>Log in</Quiet>
        </>
      ),
    },
    pick: {
      body: <Title>What are you learning?</Title>,
      foot: (
        <div className="grid gap-3">
          {(Object.keys(START_NOTES) as Pick[]).map((p) => (
            <Pen
              key={p}
              onClick={() => {
                setPick(p)
                setOverrides({})
                go("note")
              }}
            >
              {START_NOTES[p].label}
            </Pen>
          ))}
        </div>
      ),
    },
    note: {
      body: (
        <div className="grid gap-6">
          <Title>{note.title}</Title>
          <ul className="grid gap-3 text-lg leading-relaxed [&>li]:relative [&>li]:pl-5 [&>li]:before:absolute [&>li]:before:left-0 [&>li]:before:text-muted-foreground [&>li]:before:content-['–']">
            {note.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      ),
      foot: (
        <Pen main onClick={() => go("check")}>
          Next
        </Pen>
      ),
    },
    check: {
      body: (
        <div className="flex flex-1 flex-col">
          <Title>{note.question}</Title>
          {voice.supported && (
            <div className="mt-auto grid justify-items-center gap-4 pb-4">
              <motion.button
                {...press}
                type="button"
                onClick={voice.listening ? voice.stop : voice.start}
                aria-label={voice.listening ? "Stop" : "Answer out loud"}
                className="relative grid size-24 place-items-center rounded-full"
              >
                <Circle className={cn("inset-0 size-full", spoken && "text-muted-foreground/70")} />
                {voice.listening && <span className="absolute inset-3 animate-ping rounded-full bg-foreground/10" />}
                {voice.listening ? <Square className="size-6" /> : <Mic className="size-8" strokeWidth={1.6} />}
              </motion.button>
              <p aria-live="polite" className="text-sm text-muted-foreground">
                {voice.listening ? "Listening… tap to stop" : spoken ? "Tap to say more" : "Answer out loud"}
              </p>
              {voice.error && <p className="text-sm">{voice.error}</p>}
            </div>
          )}
        </div>
      ),
      foot:
        spoken || !voice.supported ? (
          <Pen
            main
            onClick={() => {
              voice.stop()
              go("answer")
            }}
          >
            Show answer
          </Pen>
        ) : (
          <Quiet
            onClick={() => {
              voice.stop()
              go("answer")
            }}
          >
            In my head
          </Quiet>
        ),
    },
    answer: {
      body: (
        <div className="grid gap-6">
          <Title>{note.question}</Title>
          <Ticks items={note.points} ticked={ticked} onToggle={(k) => setOverrides((o) => ({ ...o, [k]: !ticked[k] }))} />
        </div>
      ),
      // The suggested rating (from the ticks) has the white pen; one tap confirms.
      foot: (
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              [1, "Forgot"],
              [2, "Shaky"],
              [3, "Nailed it"],
            ] as const
          ).map(([r, label]) => (
            // The suggested one gets a hand-drawn oval around the word; the others are plain grey words.
            <motion.button key={r} {...press} type="button" onClick={() => rate(r)} className="group flex min-h-20 items-center justify-center">
              <span className={cn("relative px-1.5 py-1 text-lg font-medium whitespace-nowrap transition-colors", r === suggested ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")}>
                {r === suggested && <Circle />}
                {label}
              </span>
            </motion.button>
          ))}
        </div>
      ),
    },
    save: {
      body: <Title>Nice! Keep your progress.</Title>,
      foot: (
        <>
          {providers.google || providers.github ? (
            <>
              <div className="grid gap-3">
                {providers.google && (
                  <Pen onClick={() => signIn("google")} disabled={busy}>
                    Continue with Google
                  </Pen>
                )}
                {providers.github && (
                  <Pen onClick={() => signIn("github")} disabled={busy}>
                    Continue with GitHub
                  </Pen>
                )}
              </div>
              <Quiet onClick={keepAsGuest} disabled={busy}>
                Not now
              </Quiet>
            </>
          ) : (
            <Pen main onClick={keepAsGuest} disabled={busy}>
              Keep it
            </Pen>
          )}
          {error && <p className="text-center text-sm">{error}</p>}
        </>
      ),
    },
    remind: {
      body: <Title>When should we remind you?</Title>,
      // Evening is already picked (white pen). Two times only: 3 choices at most with Not now.
      foot: (
        <>
          <div className="grid gap-3">
            <Pen onClick={() => remind("09:00")} disabled={busy}>
              Morning
            </Pen>
            <Pen main onClick={() => remind("20:00")} disabled={busy}>
              Evening
            </Pen>
          </div>
          <Quiet onClick={() => remind(null)} disabled={busy}>
            Not now
          </Quiet>
        </>
      ),
    },
    done: {
      body: (
        <div className="flex items-center gap-2">
          <Title>Done!</Title>
          <Rays className="mb-7 h-6 w-12" />
        </div>
      ),
      foot: (
        <Pen
          main
          onClick={() => {
            router.push("/")
            router.refresh()
          }}
        >
          Go to Home
        </Pen>
      ),
    },
  }

  // Back is there until the progress is saved; after that there's nothing to go back to.
  const canGoBack = !["welcome", "remind", "done"].includes(step)
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-6 pt-4">
      {/* Back and a pen line for the steps left. No numbers. */}
      <header className={cn("flex h-12 items-center gap-3", (step === "welcome" || step === "done") && "invisible")}>
        <button
          type="button"
          aria-label="Back"
          onClick={() => {
            voice.stop()
            setI(Math.max(0, i - 1))
          }}
          className={cn("-ml-2.5 grid size-11 shrink-0 place-items-center text-muted-foreground transition-colors hover:text-foreground", !canGoBack && "invisible")}
        >
          <ChevronLeft className="size-6" />
        </button>
        <div className="relative h-3 flex-1" aria-hidden="true">
          {[false, true].map((ink) => (
            <svg
              key={String(ink)}
              viewBox="0 0 400 12"
              preserveAspectRatio="none"
              fill="none"
              className={cn("absolute inset-0 size-full transition-[clip-path] duration-500", ink ? "text-mark" : "text-border")}
              style={ink ? { clipPath: `inset(0 ${100 - (i / (STEPS.length - 1)) * 100}% 0 0)` } : undefined}
            >
              <path d="M2 7 C 90 3, 200 9, 300 5 S 380 7, 398 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          ))}
        </div>
        <span className="w-8.5 shrink-0" />
      </header>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.2 }}
          className="flex flex-1 flex-col"
        >
          <main className={cn("flex flex-1 flex-col pb-10", step === "welcome" || step === "done" ? "justify-center" : "pt-12")}>{screens[step].body}</main>
          <div className="mb-[max(1.5rem,env(safe-area-inset-bottom))] grid gap-2">{screens[step].foot}</div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
