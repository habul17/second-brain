import { redirect } from "next/navigation"
import { ShareSaver } from "@/components/share-saver"

export const metadata = { title: "Saving" }

/** Android's Share menu lands here. The page is saved by an action from the page itself, never by this request. */
export default async function SharePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 50_000) : "")
  const shared = { title: one(p.title), text: one(p.text), url: one(p.url) }
  // Nothing came along: nothing to save.
  if (!Object.values(shared).some((v) => v.trim())) redirect("/")
  return <ShareSaver shared={shared} />
}
