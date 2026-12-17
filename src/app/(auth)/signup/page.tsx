import { SignupForm } from "@/components/auth-forms"
import { socialProviders } from "@/lib/auth"
import { visitor } from "../visitor"

export const metadata = { title: "Sign up" }

export default async function SignupPage() {
  return <SignupForm providers={socialProviders} visitor={await visitor()} />
}
