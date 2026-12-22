"use client"

import { useRouter } from "next/navigation"
import { createSectionAction } from "@/actions/library"
import { Plus } from "lucide-react"
import { QuietButton } from "@/components/kit"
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
        <QuietButton>
          <Plus className="size-4" /> New section
        </QuietButton>
      }
    />
  )
}
