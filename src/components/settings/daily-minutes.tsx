"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { setDailyMinutesAction } from "@/actions/settings"
import { Row } from "@/components/kit"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const OPTIONS = [5, 10, 15, 20, 30]

export function DailyMinutes({ value }: { value: number }) {
  const [minutes, setMinutes] = useState(value)
  const [, startTransition] = useTransition()

  return (
    <Row label="Daily review">
      <Select
        value={String(minutes)}
        onValueChange={(v) => {
          const m = Number(v)
          setMinutes(m)
          startTransition(async () => {
            try {
              await setDailyMinutesAction(m)
              toast(`Daily review: about ${m} minutes`)
            } catch {
              setMinutes(minutes)
              toast("Couldn't change it. Check your connection.")
            }
          })
        }}
      >
        <SelectTrigger aria-label="Minutes of review per day">
          {/* Written out, so it is there from the first moment (the menu itself only knows it later). */}
          <SelectValue>{minutes} min</SelectValue>
        </SelectTrigger>
        <SelectContent position="popper" align="end">
          {OPTIONS.map((m) => (
            <SelectItem key={m} value={String(m)}>
              {m} min
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Row>
  )
}
