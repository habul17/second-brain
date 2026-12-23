"use client"

import { useEffect } from "react"
import { keepDevice } from "@/lib/push-client"

/** Registers the service worker: makes the site installable and lets reminders reach this device. `remind`: whose reminders are on. */
export function RegisterServiceWorker({ remind }: { remind: string | null }) {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => (remind ? keepDevice(remind) : undefined))
        .catch(() => {})
    }
  }, [remind])
  return null
}

type InstallPrompt = Event & { prompt: () => Promise<void> }

// Android Chrome offers "install" once, early, when the page loads: keep it for the review's "Done!" screen.
let installPrompt: InstallPrompt | null = null
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault()
    installPrompt = e as InstallPrompt
  })
  window.addEventListener("appinstalled", () => {
    installPrompt = null
  })
}

const SHOWN = "add-to-home-shown"

/**
 * Whether "Add to Home Screen" should show now: only in the browser (not the installed app), only once ever,
 * and only where it can work (Android's install offer, or an iPhone, which needs Share › Add to Home Screen).
 * Marks it shown.
 */
export function takeAddToHome(): "prompt" | "iphone" | null {
  try {
    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone
    if (installed || localStorage.getItem(SHOWN)) return null
    const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent)
    const kind = installPrompt ? "prompt" : iphone ? "iphone" : null
    if (kind) localStorage.setItem(SHOWN, "1")
    return kind
  } catch {
    return null
  }
}

/** Opens Android's own install offer. */
export async function askToInstall() {
  const prompt = installPrompt
  installPrompt = null
  await prompt?.prompt().catch(() => {})
}
