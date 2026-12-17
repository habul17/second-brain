import { LoginForm } from "@/components/auth-forms"
import { socialProviders } from "@/lib/auth"
import { canSendEmail } from "@/lib/email"
import { visitor } from "../visitor"

export const metadata = { title: "Log in" }

export default async function LoginPage() {
  return <LoginForm providers={socialProviders} canReset={canSendEmail} visitor={await visitor()} />
}
