"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowRight, Loader2 } from "lucide-react"
import { seedDemoAction } from "@/actions/start"
import { authClient } from "@/lib/auth-client"
import { cn } from "cn"
import { Arrow, Outline, PenLine, Underline } from "@/components/scribbles"

export interface Providers {
  google: boolean
  github: boolean
}

export interface Note {
  text: ReactNode
  accent?: boolean
}

/**
 * One auth screen: a small label, a big heading with a pen underline, the form,
 * and handwritten notes in the margin (under the form on phones).
 */
function Screen({ label, title, subtitle, notes = [], children }: { label: string; title: string; subtitle?: ReactNode; notes?: Note[]; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-10 lg:grid-cols-[420px_minmax(0,1fr)]">
      <div className="grid content-start">
        <p className="mb-1.5 text-muted-foreground">{label}</p>
        <div className="w-fit max-w-full">
          <h1 className="text-[2.6rem] leading-[1.05] font-medium tracking-[-0.04em] text-balance sm:text-[56px]">{title}</h1>
          <Underline thick className="h-4" />
        </div>
        {subtitle && <p className="mt-4 leading-relaxed text-muted-foreground">{subtitle}</p>}
        <div className="mt-10 grid gap-5">{children}</div>
      </div>
      {notes.length > 0 && (
        <ul className="grid content-center gap-10 lg:pt-44">
          {notes.map((n, i) => (
            <li key={i} className={cn("flex items-center gap-2.5 text-lg leading-snug", n.accent ? "text-mark" : "text-muted-foreground")}>
              <Arrow className="hidden -scale-x-100 lg:block" />
              <span>{n.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A field with its label above and a pen-line underneath. `aside` sits at the label's right (e.g. "Forgot it?"). */
function Field({ label, aside, ...props }: { label: string; aside?: ReactNode } & React.ComponentProps<"input">) {
  return (
    <label className="grid gap-0.5">
      <span className="flex justify-between text-[13px] text-muted-foreground">
        {label}
        {aside}
      </span>
      <span className="relative">
        <input className="peer h-12 w-full min-w-0 bg-transparent px-0.5 text-base outline-none placeholder:text-muted-foreground/60" {...props} />
        <PenLine />
      </span>
    </label>
  )
}

function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="text-sm text-bad">
      {children}
    </p>
  )
}

// Buttons are drawn with a pen (see Outline): the main one in the accent, the rest in thin grey.
const pill =
  "group relative mt-1.5 inline-flex h-13 w-full items-center justify-center gap-2.5 rounded-lg font-semibold transition-transform active:translate-y-px disabled:opacity-60"
const ghost =
  "group relative inline-flex h-12 flex-1 items-center justify-center gap-2.5 rounded-lg text-sm transition-transform active:translate-y-px disabled:opacity-60"
const link = "text-foreground underline decoration-mark underline-offset-4 hover:decoration-2"
const quiet = "rounded-sm text-muted-foreground hover:text-foreground"

function useSubmit() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(fn: () => Promise<{ error?: { message?: string; code?: string } | null } | void>) {
    setPending(true)
    setError(null)
    try {
      const res = await fn()
      if (res && res.error) setError(res.error.message ?? "Something went wrong. Try again.")
      return res
    } finally {
      setPending(false)
    }
  }
  return { pending, error, setError, run }
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path fill="currentColor" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.47C16.68 3.7 14.55 2.75 12 2.75 6.9 2.75 2.75 6.9 2.75 12S6.9 21.25 12 21.25c5.34 0 8.88-3.75 8.88-9.04 0-.6-.07-1.06-.15-1.51Z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path fill="currentColor" d="M12 2.25a9.75 9.75 0 0 0-3.08 19c.49.09.67-.21.67-.47v-1.66c-2.71.59-3.28-1.31-3.28-1.31-.45-1.13-1.09-1.43-1.09-1.43-.89-.61.07-.6.07-.6.98.07 1.5 1.01 1.5 1.01.87 1.5 2.29 1.07 2.85.82.09-.63.34-1.07.62-1.31-2.17-.25-4.44-1.08-4.44-4.82 0-1.07.38-1.94 1.01-2.62-.1-.25-.44-1.24.1-2.59 0 0 .82-.26 2.68 1a9.3 9.3 0 0 1 4.88 0c1.86-1.26 2.68-1 2.68-1 .53 1.35.2 2.34.1 2.59.63.68 1.01 1.55 1.01 2.62 0 3.75-2.28 4.57-4.45 4.81.35.3.66.9.66 1.81v2.68c0 .26.18.57.68.47A9.75 9.75 0 0 0 12 2.25Z" />
    </svg>
  )
}

/** Signs in as a fresh throwaway account filled with sample pages and cards, so visitors can try the app without signing up. */
function DemoLink() {
  const router = useRouter()
  const { pending, error, run } = useSubmit()

  async function start() {
    const res = await run(() => authClient.signIn.anonymous())
    if (res && !res.error) {
      await seedDemoAction()
      router.replace("/")
      router.refresh()
    }
  }

  return (
    <>
      just looking?{" "}
      <button type="button" onClick={start} disabled={pending} className="text-mark underline underline-offset-4 disabled:opacity-60">
        {pending ? "starting…" : "try the demo"}
      </button>
      , no sign-up
      {error && <span className="block font-sans text-sm text-bad">{error}</span>}
    </>
  )
}

function SocialButtons({ providers }: { providers: Providers }) {
  const [busy, setBusy] = useState<string | null>(null)
  if (!providers.google && !providers.github) return null

  async function signIn(provider: "google" | "github") {
    setBusy(provider)
    await authClient.signIn.social({ provider, callbackURL: "/" })
  }

  return (
    <div className="flex gap-3">
      {providers.google && (
        <button type="button" className={ghost} onClick={() => signIn("google")} disabled={busy !== null}>
          <Outline />
          {busy === "google" ? <Loader2 className="size-4 animate-spin" /> : <GoogleIcon />} Google
        </button>
      )}
      {providers.github && (
        <button type="button" className={ghost} onClick={() => signIn("github")} disabled={busy !== null}>
          <Outline />
          {busy === "github" ? <Loader2 className="size-4 animate-spin" /> : <GitHubIcon />} GitHub
        </button>
      )}
    </div>
  )
}

function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button type="submit" className={pill} disabled={pending}>
      <Outline strong />
      {pending ? <Loader2 className="size-4 animate-spin" /> : null} {children} {!pending && <ArrowRight className="size-4" />}
    </button>
  )
}

/** Who's signing in: a guest from the first 2 minutes (their notes are kept), someone in the demo, or a visitor. */
type Visitor = "guest" | "demo" | null

export function LoginForm({ providers, canReset, visitor = null }: { providers: Providers; canReset: boolean; visitor?: Visitor }) {
  const router = useRouter()
  const { pending, error, run } = useSubmit()

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const res = await run(() =>
      authClient.signIn.email({ email: String(form.get("email")), password: String(form.get("password")), callbackURL: "/" }),
    )
    if (res && !res.error) {
      router.replace("/")
      router.refresh()
    }
  }

  const notes: Note[] = [
    ...(canReset ? [{ text: "forgot it? happens. we'll email a link" }] : []),
    { text: "one tap, back to your notes", accent: true },
    // Already a guest or in the demo: a second throwaway account isn't allowed.
    ...(visitor ? [] : [{ text: <DemoLink /> }]),
  ]

  return (
    <Screen label="Log in" title="Pick up where you left off" notes={notes}>
      <form onSubmit={onSubmit} className="grid gap-5.5">
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aside={
            canReset && (
              <Link href="/forgot-password" className={quiet}>
                Forgot it?
              </Link>
            )
          }
        />
        <ErrorText>{error}</ErrorText>
        <Submit pending={pending}>Log in</Submit>
      </form>
      <SocialButtons providers={providers} />
      <p className="mt-3 text-muted-foreground">
        No account yet?{" "}
        <Link href="/signup" className={link}>
          Create one
        </Link>
      </p>
    </Screen>
  )
}

export function SignupForm({ providers, visitor = null }: { providers: Providers; visitor?: Visitor }) {
  const router = useRouter()
  const { pending, error, run } = useSubmit()

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const res = await run(() =>
      authClient.signUp.email({
        name: String(form.get("name")),
        email: String(form.get("email")),
        password: String(form.get("password")),
        callbackURL: "/",
      }),
    )
    if (res && !res.error) {
      router.replace("/")
      router.refresh()
    }
  }

  const notes: Note[] = [
    { text: "learn with Claude, it saves each note here" },
    { text: "notes come back right before you'd forget them", accent: true },
    ...(visitor ? [] : [{ text: <DemoLink /> }]),
  ]

  return (
    <Screen label="Create account" title={visitor === "guest" ? "Keep your notes" : "Start your second brain"} notes={notes}>
      <form onSubmit={onSubmit} className="grid gap-5.5">
        <Field label="Name" name="name" autoComplete="name" required />
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
        <Field label="Password (8 or more characters)" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <ErrorText>{error}</ErrorText>
        <Submit pending={pending}>Create account</Submit>
      </form>
      <SocialButtons providers={providers} />
      <p className="mt-3 text-muted-foreground">
        Have an account?{" "}
        <Link href="/login" className={link}>
          Log in
        </Link>
      </p>
    </Screen>
  )
}

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false)
  const { pending, error, run } = useSubmit()

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget).get("email"))
    const res = await run(() => authClient.requestPasswordReset({ email, redirectTo: "/reset-password" }))
    if (res && !res.error) setSent(true)
  }

  const back = (
    <p className="text-muted-foreground">
      <Link href="/login" className={link}>
        Back to log in
      </Link>
    </p>
  )

  if (sent) {
    return (
      <Screen
        label="Forgot password"
        title="Check your inbox"
        subtitle="If that email has an account, a reset link is on its way."
        notes={[{ text: "not there in a minute? check spam" }, { text: "the link works for 1 hour", accent: true }]}
      >
        {back}
      </Screen>
    )
  }

  return (
    <Screen
      label="Forgot password"
      title="Get a reset link"
      notes={[{ text: "happens to everyone" }, { text: "we'll email you a link to pick a new one", accent: true }]}
    >
      <form onSubmit={onSubmit} className="grid gap-5.5">
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
        <ErrorText>{error}</ErrorText>
        <Submit pending={pending}>Send reset link</Submit>
      </form>
      {back}
    </Screen>
  )
}

export function ResetPasswordForm() {
  const router = useRouter()
  const params = useSearchParams()
  const token = params.get("token")
  const { pending, error, run } = useSubmit()

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const newPassword = String(new FormData(e.currentTarget).get("password"))
    const res = await run(() => authClient.resetPassword({ newPassword, token: token ?? "" }))
    if (res && !res.error) router.push("/login")
  }

  if (!token || params.get("error")) {
    return (
      <Screen label="Reset password" title="This link has expired" subtitle="Reset links work for 1 hour. Ask for a new one.">
        <Link href="/forgot-password" className={pill}>
          <Outline strong />
          Get a new link <ArrowRight className="size-4" />
        </Link>
      </Screen>
    )
  }

  return (
    <Screen
      label="Reset password"
      title="Choose a new password"
      notes={[{ text: "8 or more characters" }, { text: "then log in with it, on every device", accent: true }]}
    >
      <form onSubmit={onSubmit} className="grid gap-5.5">
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <ErrorText>{error}</ErrorText>
        <Submit pending={pending}>Save password</Submit>
      </form>
    </Screen>
  )
}
