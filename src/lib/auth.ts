import "server-only"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { anonymous } from "better-auth/plugins"
import { db } from "@/db"
import * as schema from "@/db/schema"
import { sendEmail } from "@/lib/email"
import { seedDemo } from "@/server/demo"
import { createStarterSections } from "@/server/sections"

const google =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
    : undefined
const github =
  process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
    ? { clientId: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET }
    : undefined

/** Which "Continue with…" buttons to show. */
export const socialProviders = { google: Boolean(google), github: Boolean(github) }

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your Second Brain password",
        intro: "Tap the button to choose a new password. The link works for 1 hour.",
        button: "Reset password",
        url,
      })
    },
  },
  socialProviders: { ...(google && { google }), ...(github && { github }) },
  account: { accountLinking: { enabled: true, trustedProviders: ["google", "github"] } },
  session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
    // Each demo click creates a user, so keep it tight.
    customRules: { "/sign-in/anonymous": { window: 60, max: 3 } },
  },
  databaseHooks: {
    user: {
      create: {
        // Every new brain starts with the three default sections; demo brains also get sample notes.
        after: async (user) => {
          await createStarterSections(user.id)
          if (user.isAnonymous) await seedDemo(user.id)
        },
      },
    },
  },
  plugins: [anonymous({ generateName: () => "Demo" }), nextCookies()],
})

export type Session = typeof auth.$Infer.Session
