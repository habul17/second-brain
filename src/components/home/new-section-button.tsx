"use client"

import { useRouter } from "next/navigation"
import { createSectionAction } from "@/actions/library"
import { NameDialog } from "@/components/name-dialog"

export function NewSectionButton() {
  const router = useRouter()
  return (
    <NameDialog
      title="New section"
      description="A big area you learn about, like System Design or Java."
      placeholder="System Design"
      submitLabel="Create section"
      onSubmit={async (name) => {
        const id = await createSectionAction(name)
        router.push(`/s/${id}`)
      }}
      trigger={
        <button type="button" className="rounded-md text-muted-foreground transition-colors hover:text-foreground">
          + New section
        </button>
      }
    />
  )
}
