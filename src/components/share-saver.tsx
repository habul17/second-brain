"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import { saveSharedAction } from "@/actions/pages"
import { PageTitle, PenButton, QuietButton } from "@/components/kit"

type Shared = { title: string; text: string; url: string }
const PENDING = "pending-share"

// The Share menu opens the installed app. A link in a browser tab could be anyone's, so it asks first.
const noSubscribe = () => () => {}
const isInstalledApp = () => window.matchMedia("(display-mode: standalone)").matches

/** Saves what was shared as a new page and opens it. Signed out: keeps it on the phone until you log in. */
export function ShareSaver({ shared }: { shared: Shared }) {
  const router = useRouter()
  const installed = useSyncExternalStore(noSubscribe, isInstalledApp, () => null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  function save() {
    if (started.current) return
    started.current = true
    void saveSharedAction(shared)
      .catch(() => null)
      .then((res) => {
        if (res?.ok) return router.replace(`/p/${res.id}`)
        if (res && "signedOut" in res) {
          try {
            localStorage.setItem(PENDING, JSON.stringify({ ...shared, at: Date.now() }))
          } catch {}
          return router.replace("/login")
        }
        started.current = false
        setSaving(false)
        setError(res && "error" in res ? res.error : "Couldn't save it. Check your connection.")
      })
  }

  useEffect(() => {
    if (installed) save()
    // Once, when the installed app opens it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installed])

  const preview = [shared.title, shared.text, shared.url].filter(Boolean).join("\n").slice(0, 300)
  return (
    <main className="mx-auto grid min-h-svh w-full max-w-md content-center gap-6 px-6">
      {error ? (
        <>
          <p className="text-lg">{error}</p>
          <div className="grid gap-2">
            <PenButton
              main
              wide
              busy={saving}
              onClick={() => {
                setSaving(true)
                save()
              }}
            >
              Try again
            </PenButton>
            <QuietButton href="/" className="mx-auto">
              Home
            </QuietButton>
          </div>
        </>
      ) : installed === false && !saving ? (
        <>
          <PageTitle>Save to your Library?</PageTitle>
          {preview && <p className="line-clamp-4 break-words whitespace-pre-line text-muted-foreground">{preview}</p>}
          <div className="mt-6 grid gap-2">
            <PenButton
              main
              wide
              onClick={() => {
                setSaving(true)
                save()
              }}
            >
              Save
            </PenButton>
            <QuietButton href="/" className="mx-auto">
              Not now
            </QuietButton>
          </div>
        </>
      ) : (
        <p className="text-muted-foreground">Saving…</p>
      )}
    </main>
  )
}

/** One save at a time, or the same page would be made twice. */
let sending = false

/** After logging in (within the hour): saves what was shared while signed out, then opens it. */
export function PendingShare() {
  const router = useRouter()
  useEffect(() => {
    let pending: (Shared & { at?: number }) | null = null
    try {
      pending = JSON.parse(localStorage.getItem(PENDING) ?? "null")
    } catch {}
    // An old one may be someone else's, on a shared phone.
    if (!pending || !pending.at || Date.now() - pending.at > 60 * 60 * 1000) {
      try {
        localStorage.removeItem(PENDING)
      } catch {}
      return
    }
    if (sending) return
    sending = true
    const shared = { title: String(pending.title ?? ""), text: String(pending.text ?? ""), url: String(pending.url ?? "") }
    // Forgotten only once it's saved: if this fails, the next visit tries again.
    void saveSharedAction(shared)
      .then((res) => {
        if (!res.ok) return
        localStorage.removeItem(PENDING)
        router.push(`/p/${res.id}`)
      })
      .catch(() => {})
      .finally(() => {
        sending = false
      })
  }, [router])
  return null
}
