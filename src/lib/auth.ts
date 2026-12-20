import "server-only"
import { eq } from "drizzle-orm"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { anonymous } from "better-auth/plugins"
import { APIError } from "better-auth/api"
import { db } from "@/db"
import * as schema from "@/db/schema"
import { sendEmail } from "@/lib/email"
import { keepGuestNotes, keepGuestPages } from "@/server/guest"
import { isOwner } from "@/server/owner"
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
  user: {
    // Settings › Delete account (deleteAccountAction). Everything the user made cascades from the user row.
    deleteUser: {
      enabled: true,
      // The owner's account is never deleted, whatever asks for it.
      beforeDelete: async (user) => {
        if (isOwner(user.id)) throw new APIError("FORBIDDEN", { message: "This account can't be deleted." })
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 60,
    updateAge: 60 * 60 * 24,
    // Pages trust a signed copy of the session in a cookie for 5 minutes, instead of asking the database every time.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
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
        // Every new brain starts with the three default sections. "Try the demo" adds the sample notes itself
        // (seedDemoAction), so a guest from the first 2 minutes starts with only their own first note.
        after: async (user) => {
          await createStarterSections(user.id)
        },
      },
    },
  },
  plugins: [
    anonymous({
      generateName: () => "Demo",
      // We delete the throwaway account ourselves, after a guest's notes are safely moved (keepGuestNotes).
      disableDeleteAnonymousUser: true,
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        const from = anonymousUser.user.id
        if (from === newUser.user.id) return
        // Pages a guest wrote are theirs, demo or not: they move before the guest is deleted.
        await keepGuestPages(from, newUser.user.id)
        // A guest from the first 2 minutes keeps their notes. The demo's sample notes aren't kept.
        // The name is read from the database: the session's copy can be up to 5 minutes old (cookieCache).
        const [row] = await db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, from))
        if (row?.name === "Guest") await keepGuestNotes(from, newUser.user.id)
        else await db.delete(schema.user).where(eq(schema.user.id, from))
      },
    }),
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session
