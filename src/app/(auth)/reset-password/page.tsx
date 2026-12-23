import { Suspense } from "react"
import { ResetPasswordForm } from "@/components/auth-forms"
import { getUser } from "@/server/session"

export const metadata = { title: "Reset password" }

export default async function ResetPasswordPage() {
  const user = await getUser()
  return (
    <Suspense>
      <ResetPasswordForm signedIn={Boolean(user && !user.isAnonymous)} />
    </Suspense>
  )
}
