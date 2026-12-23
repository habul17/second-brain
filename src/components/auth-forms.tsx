"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowRight } from "lucide-react"
import { toast } from "sonner"
import { seedDemoAction } from "@/actions/start"
import { authClient } from "@/lib/auth-client"
import { withNext } from "@/lib/next-path"
import { ErrorText, Field, PenButton, Spinner, TextLink } from "@/components/kit"
import { Underline } from "@/components/scribbles"

export interface Providers {
  google: boolean
  github: boolean
}

/** One auth screen: a big heading with a pen underline, then the form. Nothing else. */
function Screen({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-md content-start">
      <div className="w-fit max-w-full">
        <h1 className="type-display">{title}</h1>
        <Underline thick className="h-4" />
      </div>
      {subtitle && <p className="mt-4 leading-relaxed text-muted-foreground">{subtitle}</p>}
      <div className="mt-10 grid gap-5">{children}</div>
    </div>
  )
}

/** The login server's answers, in plain words. */
const SAY: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email or password isn't right.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "This email has an account already. Log in instead.",
  INVALID_EMAIL: "That email doesn't look right.",
  VALIDATION_ERROR: "That email doesn't look right.",
  PASSWORD_TOO_SHORT: "Use 8 or more characters.",
  PASSWORD_TOO_LONG: "Use 128 characters or fewer.",
}

type Failed = { message?: string; code?: string; status?: number }
const say = (e: Failed) => SAY[e.code ?? ""] ?? (e.status === 429 ? "Too many tries. Wait a minute, then try again." : "Something went wrong. Try again.")

function useSubmit() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(fn: () => Promise<{ error?: Failed | null } | void>) {
    setPending(true)
    setError(null)
    try {
      const res = await fn()
      // It worked: the button stays busy until the next screen is there, so a second tap can't send it again.
      if (!res?.error) return res
      setError(say(res.error))
      setPending(false)
      return res
    } catch {
      const message = "Couldn't connect. Check your connection."
      setError(message)
      setPending(false)
      return { error: { message } }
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
    const res = await run(async () => {
      const signedIn = await authClient.signIn.anonymous()
      // Already signed in from an earlier try: only the sample pages are left.
      if (signedIn.error && signedIn.error.code !== "ANONYMOUS_USERS_CANNOT_SIGN_IN_AGAIN_ANONYMOUSLY") return signedIn
      await seedDemoAction()
      return { error: null }
    })
    if (res && !res.error) {
      router.replace("/")
      router.refresh()
    }
  }

  return (
    <p className="text-muted-foreground">
      Just looking?{" "}
      <TextLink onClick={start} disabled={pending} className="text-foreground">
        {pending ? "Starting…" : "Try the demo"}
      </TextLink>
      {error && (
        <span role="alert" className="block text-sm text-bad">
          {error}
        </span>
      )}
    </p>
  )
}

function SocialButtons({ providers, next }: { providers: Providers; next: string }) {
  const [busy, setBusy] = useState<string | null>(null)
  if (!providers.google && !providers.github) return null

  async function signIn(provider: "google" | "github") {
    setBusy(provider)
    const res = await authClient.signIn.social({ provider, callbackURL: next }).catch(() => null)
    if (res && !res.error) return
    setBusy(null)
    toast("Couldn't connect. Check your connection.")
  }

  return (
    <div className="flex gap-3">
      {providers.google && (
        <PenButton className="flex-1" onClick={() => signIn("google")} disabled={busy !== null}>
          {busy === "google" ? <Spinner /> : <GoogleIcon />} Google
        </PenButton>
      )}
      {providers.github && (
        <PenButton className="flex-1" onClick={() => signIn("github")} disabled={busy !== null}>
          {busy === "github" ? <Spinner /> : <GitHubIcon />} GitHub
        </PenButton>
      )}
    </div>
  )
}

function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <PenButton main wide type="submit" busy={pending} className="mt-1.5">
      {children} {!pending && <ArrowRight className="size-4" />}
    </PenButton>
  )
}

/** Who's signing in: a guest from the first 2 minutes (their notes are kept), someone in the demo, or a visitor. */
type Visitor = "guest" | "demo" | null

export function LoginForm({ providers, canReset, visitor = null, next = "/" }: { providers: Providers; canReset: boolean; visitor?: Visitor; next?: string }) {
  const { pending, error, run } = useSubmit()

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const res = await run(() =>
      authClient.signIn.email({ email: String(form.get("email")), password: String(form.get("password")) }),
    )
    // A full page load (as before, when Better Auth did it): nothing of the last person stays in the app's memory.
    if (res && !res.error) window.location.replace(next)
  }

  return (
    <Screen title="Pick up where you left off">
      <form method="post" onSubmit={onSubmit} className="grid gap-5.5">
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aside={
            canReset && (
              <Link href="/forgot-password" className="rounded-sm transition-colors hover:text-foreground">
                Forgot it?
              </Link>
            )
          }
        />
        <ErrorText>{error}</ErrorText>
        <Submit pending={pending}>Log in</Submit>
      </form>
      <SocialButtons providers={providers} next={next} />
      <p className="mt-3 text-muted-foreground">
        No account yet?{" "}
        <TextLink href={withNext("/signup", next)} className="text-foreground">
          Create one
        </TextLink>
      </p>
      {/* Already a guest or in the demo: a second throwaway account isn't allowed. */}
      {!visitor && <DemoLink />}
    </Screen>
  )
}

export function SignupForm({ providers, visitor = null, next = "/" }: { providers: Providers; visitor?: Visitor; next?: string }) {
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
      }),
    )
    if (res && !res.error) {
      router.replace(next)
      router.refresh()
    }
  }

  return (
    <Screen title={visitor === "guest" ? "Keep your pages" : "Start your second brain"}>
      <form method="post" onSubmit={onSubmit} className="grid gap-5.5">
        <Field label="Name" name="name" autoComplete="name" required />
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
        <Field label="Password (8 or more characters)" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <ErrorText>{error}</ErrorText>
        <Submit pending={pending}>Create account</Submit>
      </form>
      <SocialButtons providers={providers} next={next} />
      <p className="mt-3 text-muted-foreground">
        Have an account?{" "}
        <TextLink href={withNext("/login", next)} className="text-foreground">
          Log in
        </TextLink>
      </p>
      {!visitor && <DemoLink />}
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
      <TextLink href="/login" className="text-foreground">
        Back to log in
      </TextLink>
    </p>
  )

  if (sent) {
    return (
      <Screen title="Check your inbox" subtitle="If that email has an account, a reset link is on its way.">
        {back}
      </Screen>
    )
  }

  return (
    <Screen title="Get a reset link">
      <form method="post" onSubmit={onSubmit} className="grid gap-5.5">
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
        <ErrorText>{error}</ErrorText>
        <Submit pending={pending}>Send reset link</Submit>
      </form>
      {back}
    </Screen>
  )
}

export function ResetPasswordForm({ signedIn }: { signedIn: boolean }) {
  const router = useRouter()
  const params = useSearchParams()
  const token = params.get("token")
  const { pending, error, run } = useSubmit()
  const [expired, setExpired] = useState(!token || Boolean(params.get("error")))

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const newPassword = String(new FormData(e.currentTarget).get("password"))
    const res = await run(() => authClient.resetPassword({ newPassword, token: token ?? "" }))
    if (!res) return
    if (res.error) {
      // Used already, or older than an hour.
      if ("code" in res.error && res.error.code === "INVALID_TOKEN") setExpired(true)
      return
    }
    // Every login of this account has just ended, this one too. A guest stays signed in: logging in keeps their pages.
    if (signedIn) await authClient.signOut().catch(() => {})
    toast("New password saved. Log in with it.")
    router.replace("/login")
  }

  if (expired) {
    return (
      <Screen title="This link has expired">
        <PenButton main wide href="/forgot-password">
          Get a new link <ArrowRight className="size-4" />
        </PenButton>
      </Screen>
    )
  }

  return (
    <Screen title="Choose a new password">
      <form method="post" onSubmit={onSubmit} className="grid gap-5.5">
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <ErrorText>{error}</ErrorText>
        <Submit pending={pending}>Save password</Submit>
      </form>
    </Screen>
  )
}
