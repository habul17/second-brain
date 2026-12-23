import { Download } from "lucide-react"
import { Chevron, PageTitle, Row, Rows, SectionHeading, Value } from "@/components/kit"
import { LogOutRow, ThemeRow } from "@/components/settings/account-rows"
import { ConnectClaudeRow } from "@/components/settings/claude-connect"
import { DailyMinutes } from "@/components/settings/daily-minutes"
import { DeleteAccountRow } from "@/components/settings/delete-account"
import { Reminders } from "@/components/settings/reminders"
import { accountSize, hasPassword } from "@/server/account"
import { listApiKeys } from "@/server/api-keys"
import { isOwner } from "@/server/owner"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"

export const metadata = { title: "Settings" }

const shortDate = (d: Date, timeZone: string) => d.toLocaleDateString("en", { month: "short", day: "numeric", timeZone })

/** No box: the heading and the space between groups keep them apart, and the rows line up with the page title. */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <SectionHeading>{title}</SectionHeading>
      <Rows>{children}</Rows>
    </section>
  )
}

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const user = await requireUser()
  const owner = isOwner(user.id)
  // Delete account is only for people who signed up, in the simple app.
  const canDelete = !owner && !user.isAnonymous
  const [settings, keys, params, size, password] = await Promise.all([
    pageSettings(user.id),
    listApiKeys(user.id),
    searchParams,
    canDelete ? accountSize(user.id) : null,
    canDelete ? hasPassword(user.id) : true,
  ])
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  // A guest from the start: logging out would lose their pages, so they get Sign in instead.
  const guest = user.isAnonymous && user.name === "Guest"

  return (
    <div className="mx-auto grid w-full max-w-read grid-cols-[minmax(0,1fr)] gap-11 pb-10">
      <PageTitle>Settings</PageTitle>

      <Group title="Review">
        <DailyMinutes value={settings.dailyMinutes} />
        <Reminders enabled={settings.remindersEnabled} time={settings.reminderTime} cards={!owner} />
      </Group>

      <Group title={owner ? "Notes" : "Pages"}>
        <ConnectClaudeRow
          startOpen={params.open === "claude"}
          pages={!owner}
          mcpUrl={`${appUrl}/api/mcp`}
          keys={keys.map((k) => ({
            id: k.id,
            name: k.name,
            prefix: k.prefix,
            createdAt: shortDate(k.createdAt, settings.timezone),
            lastUsedAt: k.lastUsedAt ? shortDate(k.lastUsedAt, settings.timezone) : null,
          }))}
        />
        {/* Owner: one Markdown file per note plus a full copy with review history. Others: their pages in folders, plus cards.csv. */}
        <Row label={owner ? "Download all notes" : "Download all pages"} href="/api/export" download>
          <Value>.zip</Value>
          <Download className="size-4 shrink-0 text-muted-foreground" />
        </Row>
      </Group>

      <Group title="Account">
        {/* Guests and the demo have no real name or email yet (only a made-up one). */}
        {!user.isAnonymous && (
          <>
            <Row label="Name">
              <Value>{user.name}</Value>
            </Row>
            <Row label="Email">
              <Value>{user.email}</Value>
            </Row>
          </>
        )}
        {/* The owner's app keeps it; everyone else doesn't need a row they can't change. */}
        {owner && (
          <Row label="Time zone">
            <Value>{settings.timezone.replace(/_/g, " ")}</Value>
          </Row>
        )}
        <ThemeRow />
        {/* A guest gets the way to keep their pages instead of Log out. */}
        {user.isAnonymous && (
          <Row label={guest ? `Sign in to keep your ${owner ? "notes" : "pages"}` : "Create an account"} href="/signup">
            <Chevron />
          </Row>
        )}
        {!guest && <LogOutRow />}
        {size && <DeleteAccountRow userId={user.id} pages={size.pages} cards={size.cards} password={password} />}
      </Group>
    </div>
  )
}
