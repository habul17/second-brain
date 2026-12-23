import { SignupForm } from "@/components/auth-forms"
import { socialProviders } from "@/lib/auth"
import { nextPath } from "@/lib/next-path"
import { visitor } from "../visitor"

export const metadata = { title: "Sign up" }

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const next = nextPath((await searchParams).next)
  return <SignupForm providers={socialProviders} visitor={await visitor(next)} next={next} />
}
