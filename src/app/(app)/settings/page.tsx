import Link from "next/link"
import { ChevronRight, Download } from "lucide-react"
import { LogOutRow, ThemeRow } from "@/components/settings/account-rows"
import { ConnectClaudeRow } from "@/components/settings/claude-connect"
import { DailyMinutes } from "@/components/settings/daily-minutes"
import { DeleteAccountRow } from "@/components/settings/delete-account"
import { Reminders } from "@/components/settings/reminders"
import { Group, Row, Value, rowClass } from "@/components/settings/row"
import { accountSize } from "@/server/account"
import { listApiKeys } from "@/server/api-keys"
import { isOwner } from "@/server/owner"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"

export const metadata = { title: "Settings" }

const shortDate = (d: Date, timeZone: string) => d.toLocaleDateString("en", { month: "short", day: "numeric", timeZone })

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const user = await requireUser()
  const owner = isOwner(user.id)
  // Delete account is only for people who signed up, in the simple app.
  const canDelete = !owner && !user.isAnonymous
  const [settings, keys, params, size] = await Promise.all([
    pageSettings(user.id),
    listApiKeys(user.id),
    searchParams,
    canDelete ? accountSize(user.id) : null,
  ])
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  // A guest from the start: logging out would lose their pages, so they get Sign in instead.
  const guest = user.isAnonymous && user.name === "Guest"

  return (
    <div className="mx-auto grid w-full max-w-[640px] grid-cols-[minmax(0,1fr)] gap-11 pb-10">
      <h1 className="text-[28px] leading-tight font-medium tracking-tight">Settings</h1>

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
        <a href="/api/export" download className={rowClass}>
          <span className="flex-1 font-semibold">{owner ? "Download all notes" : "Download all pages"}</span>
          <Value>.zip</Value>
          <Download className="size-4 shrink-0 text-muted-foreground" />
        </a>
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
        {guest ? (
          <Link href="/signup" className={rowClass}>
            <span className="flex-1 font-semibold">Sign in to keep your {owner ? "notes" : "pages"}</span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        ) : (
          <LogOutRow />
        )}
        {size && <DeleteAccountRow userId={user.id} pages={size.pages} cards={size.cards} />}
      </Group>
    </div>
  )
}
