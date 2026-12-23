"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createApiKeyAction, revokeApiKeyAction } from "@/actions/settings"
import { CopyButton } from "@/components/copy-button"
import { ConfirmDelete } from "@/components/section-actions"
import { Info, WithInfo } from "@/components/info"
import { Chevron, GroupLabel, PenButton, QuietButton, Row, Rows, Value } from "@/components/kit"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

interface Key {
  id: string
  name: string
  prefix: string
  createdAt: string
  lastUsedAt: string | null
}

function Step({ n, title, info, children }: { n: number; title: string; info?: string; children?: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-3.5 gap-y-2.5">
      <span className="grid size-6 place-items-center rounded-full border text-xs text-muted-foreground">{n}</span>
      <span className="flex items-center self-center font-medium">
        {title}
        {info && <Info about="this step">{info}</Info>}
      </span>
      {children && <div className="col-start-2 grid min-w-0 justify-items-start gap-2.5">{children}</div>}
    </li>
  )
}

/** The "Connect Claude" settings row. Its steps open in a pop-up (straight away for /settings?open=claude). */
export function ConnectClaudeRow({ keys, mcpUrl, startOpen, pages = false }: { keys: Key[]; mcpUrl: string; startOpen: boolean; pages?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(startOpen)
  return (
    <>
      <Row label="Connect Claude" onClick={() => setOpen(true)}>
        <Value>{keys.length ? `${keys.length} key${keys.length === 1 ? "" : "s"}` : "Not set up"}</Value>
        <Chevron />
      </Row>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next && startOpen) router.replace("/settings", { scroll: false })
        }}
      >
        {/* The box stays still; only what's inside it scrolls. */}
        <DialogContent
          aria-describedby={undefined}
          // The box itself takes the focus, not the "i" (the first thing in it).
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement).focus()
          }}
          className="flex max-h-[calc(100svh-2rem)] max-w-lg flex-col"
        >
          <DialogHeader className="pr-10">
            <WithInfo about="Connect Claude" info={`Claude saves ${pages ? "pages" : "notes"} here while you learn. You set it up once, in Claude Code.`}>
              <DialogTitle>Connect Claude</DialogTitle>
            </WithInfo>
          </DialogHeader>
          <div className="-mx-2 min-h-0 overflow-y-auto px-2 pb-1">
            <ClaudeConnect keys={keys} mcpUrl={mcpUrl} pages={pages} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function ClaudeConnect({ keys, mcpUrl, pages }: { keys: Key[]; mcpUrl: string; pages: boolean }) {
  const router = useRouter()
  const [newKey, setNewKey] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [revoking, setRevoking] = useState<Key | null>(null)

  async function create() {
    setCreating(true)
    try {
      const device = /Mac/.test(navigator.userAgent) ? "Mac" : /Windows/.test(navigator.userAgent) ? "Windows" : "Linux"
      setNewKey(await createApiKeyAction(`Claude Code (${device})`))
      router.refresh()
    } catch {
      toast("Couldn't make a key. Check your connection.")
    } finally {
      setCreating(false)
    }
  }

  const command = `claude mcp add --transport http --scope user second-brain ${mcpUrl} --header "Authorization: Bearer ${newKey ?? "YOUR_KEY"}"`

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
      <ol className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <Step n={1} title="Make a key">
          {newKey ? (
            <>
              <span className="text-sm text-muted-foreground">You see this key only once.</span>
              <code className="w-full rounded-lg border bg-card px-3 py-2.5 font-mono text-xs break-all">{newKey}</code>
              <CopyButton text={newKey} label="Copy key" />
            </>
          ) : (
            <PenButton main onClick={create} busy={creating}>
              Make a key
            </PenButton>
          )}
        </Step>
        <Step n={2} title="Run this once in your terminal">
          <pre className="w-full overflow-x-auto rounded-lg border bg-card px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">{command}</pre>
          <CopyButton text={command} label="Copy command" main={!!newKey} />
        </Step>
        <Step
          n={3}
          title="Say “save this to my second brain”"
          info={`Say it to Claude once you fully understand something. Claude ${pages ? "writes a page and puts it in the right folder" : "writes every step and puts the note in the right section"}.`}
        />
      </ol>

      {keys.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)]">
          <GroupLabel>Your keys</GroupLabel>
          <Rows>
            {keys.map((k) => (
              <div key={k.id} className="flex items-center gap-3 py-2">
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate">{k.name}</span>
                  <span className="truncate text-sm text-muted-foreground">
                    {k.prefix}… · {k.lastUsedAt ? `last used ${k.lastUsedAt}` : "never used"}
                  </span>
                </span>
                <QuietButton className="mr-0" onClick={() => setRevoking(k)}>
                  Remove
                </QuietButton>
              </div>
            ))}
          </Rows>
        </div>
      )}

      <ConfirmDelete
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={`Remove "${revoking?.name}"?`}
        description={`Claude stops being able to save ${pages ? "pages" : "notes"} with this key. You can make a new one any time.`}
        onConfirm={async () => {
          if (revoking) {
            await revokeApiKeyAction(revoking.id)
            // The key on screen was this one: it no longer works, so "Make a key" is back.
            if (newKey?.startsWith(revoking.prefix)) setNewKey(null)
          }
          router.refresh()
        }}
      />
    </div>
  )
}
