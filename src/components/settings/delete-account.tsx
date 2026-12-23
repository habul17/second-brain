"use client"

import { useState } from "react"
import { Download, Trash2 } from "lucide-react"
import { deleteAccountAction } from "@/actions/account"
import { ErrorText, Field, PenButton, QuietButton, Row } from "@/components/kit"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** "Your 12 pages and 40 cards will be deleted for good." An empty account just says the account goes. */
function whatGoes(pages: number, cards: number) {
  if (!pages) return "Your account will be deleted for good."
  return `Your ${plural(pages, "page")}${cards ? ` and ${plural(cards, "card")}` : ""} will be deleted for good.`
}

/** Settings › Delete account: a quiet row, then one pen pop-up that says what goes and asks for the password. */
export function DeleteAccountRow({ userId, pages, cards, password: asks = true }: { userId: string; pages: number; cards: number; password?: boolean }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const password = String(new FormData(e.currentTarget).get("password") ?? "")
    if (asks && !password) return setError("Type your password.")
    setPending(true)
    setError(null)
    const res = await deleteAccountAction(password).catch(() => ({ error: "Couldn't delete it. Try again." }))
    if ("error" in res) {
      setError(res.error)
      setPending(false)
      return
    }
    // What this account kept on the device (recent pages, streak news) is stored under keys ending in its id.
    for (const key of Object.keys(localStorage)) if (key.endsWith(`:${userId}`)) localStorage.removeItem(key)
    // A full page load: nothing of the account stays in the app's memory, and Back can't come back here.
    window.location.replace("/")
  }

  return (
    <>
      <Row
        label="Delete account"
        quiet
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      />
      <AlertDialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>{whatGoes(pages, cards)}</AlertDialogDescription>
          </AlertDialogHeader>
          {pages > 0 && (
            <QuietButton href="/api/export" download>
              <Download className="size-4" /> Download all pages first
            </QuietButton>
          )}
          <form onSubmit={onSubmit} className="relative grid gap-6">
            {asks && <Field label="Password" name="password" type="password" autoComplete="current-password" disabled={pending} />}
            <ErrorText className="-mt-3">{error}</ErrorText>
            {/* Phones: the delete button gets the full width and "Keep it" sits under it, so neither wraps. */}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-6">
              <AlertDialogCancel asChild>
                <QuietButton disabled={pending} className="max-sm:mx-auto">
                  Keep it
                </QuietButton>
              </AlertDialogCancel>
              <PenButton danger type="submit" busy={pending}>
                {!pending && <Trash2 className="size-4" />} Delete for good
              </PenButton>
            </div>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
