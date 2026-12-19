import { redirect } from "next/navigation"
import { ImportView } from "@/components/pages/import-view"
import { isOwner } from "@/server/owner"
import { requireUser } from "@/server/session"

export const metadata = { title: "Import" }

/** Import from Notion or Obsidian, in focus mode. Only in the simple app. */
export default async function ImportPage() {
  const user = await requireUser()
  if (isOwner(user.id)) redirect("/library")
  return (
    // data-full: the layout drops its padding; the page sets its own.
    <div data-full>
      <ImportView />
    </div>
  )
}
