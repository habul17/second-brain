import { LoginForm } from "@/components/auth-forms"
import { socialProviders } from "@/lib/auth"
import { canSendEmail } from "@/lib/email"
import { nextPath } from "@/lib/next-path"
import { visitor } from "../visitor"

export const metadata = { title: "Log in" }

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const next = nextPath((await searchParams).next)
  return <LoginForm providers={socialProviders} canReset={canSendEmail} visitor={await visitor(next)} next={next} />
}
