import { ReducedMotion } from "@/components/motion-config"
import { RegisterServiceWorker } from "@/components/pwa"
import { PendingShare } from "@/components/share-saver"
import { TabBar } from "@/components/tab-bar"
import { TimezoneSync } from "@/components/timezone-sync"
import { TopBar } from "@/components/top-bar"
import { UserIdProvider } from "@/components/user-id"
import { isOwner } from "@/server/owner"
import { requireUser } from "@/server/session"
import { pageSettings } from "@/server/settings"

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser()
  const settings = await pageSettings(user.id)
  return (
    <ReducedMotion>
      <UserIdProvider id={user.id}>
      <div className="min-h-svh">
        <TopBar simple={!isOwner(user.id)} />
        {/* Pages marked data-full (the note reader, a review) set their own width and padding. */}
        <main className="mx-auto w-full max-w-5xl px-6 pt-8 pb-28 sm:pt-12 sm:pb-24 has-[[data-full]]:max-w-none has-[[data-full]]:p-0">{children}</main>
        <TabBar place="bottom" />
        <TimezoneSync saved={settings.timezone} />
        <RegisterServiceWorker />
        <PendingShare />
      </div>
      </UserIdProvider>
    </ReducedMotion>
  )
}
