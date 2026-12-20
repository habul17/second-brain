"use client"

import { useState } from "react"
import { Download, Loader2, Trash2 } from "lucide-react"
import { AlertDialog as AlertDialogPrimitive } from "radix-ui"
import { cn } from "cn"
import { deleteAccountAction } from "@/actions/account"
import { penButton, penPanel, quietButton } from "@/components/pen"
import { Outline, PenBox, PenLine } from "@/components/scribbles"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Row } from "./row"

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** "Your 12 pages and 40 cards will be deleted for good." An empty account just says the account goes. */
function whatGoes(pages: number, cards: number) {
  if (!pages) return "Your account will be deleted for good."
  return `Your ${plural(pages, "page")}${cards ? ` and ${plural(cards, "card")}` : ""} will be deleted for good.`
}

/** Settings › Delete account: a quiet row, then one pen pop-up that says what goes and asks for the password. */
export function DeleteAccountRow({ userId, pages, cards }: { userId: string; pages: number; cards: number }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const password = String(new FormData(e.currentTarget).get("password") ?? "")
    if (!password) return setError("Type your password.")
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
        <AlertDialogContent className={penPanel}>
          <PenBox />
          <AlertDialogHeader className="grid-rows-none place-items-start gap-2 text-left">
            <AlertDialogTitle className="text-lg font-medium">Delete your account?</AlertDialogTitle>
            <AlertDialogDescription className="text-pretty">{whatGoes(pages, cards)}</AlertDialogDescription>
          </AlertDialogHeader>
          {pages > 0 && (
            <a href="/api/export" download className={cn(quietButton, "w-fit gap-2")}>
              <Download className="size-4" /> Download all pages first
            </a>
          )}
          <form onSubmit={onSubmit} className="grid gap-6">
            <label className="grid gap-0.5">
              <span className="text-[13px] text-muted-foreground">Password</span>
              <span className="relative">
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  disabled={pending}
                  className="peer h-12 w-full min-w-0 bg-transparent px-0.5 text-base outline-none"
                />
                <PenLine />
              </span>
            </label>
            {error && (
              <p role="alert" className="-mt-3 text-sm text-bad">
                {error}
              </p>
            )}
            {/* Phones: the delete button gets the full width and "Keep it" sits under it, so neither wraps. */}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-6">
              <AlertDialogPrimitive.Cancel type="button" disabled={pending} className={cn(quietButton, "justify-center")}>
                Keep it
              </AlertDialogPrimitive.Cancel>
              <button type="submit" disabled={pending} className={cn(penButton, "whitespace-nowrap text-bad")}>
                <Outline />
                {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete for good
              </button>
            </div>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
