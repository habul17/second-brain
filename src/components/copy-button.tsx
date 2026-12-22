"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { PenButton } from "@/components/kit"

/** Copies some text, and says "Copied" for a moment. */
export function CopyButton({ text, label = "Copy", main, wide }: { text: string; label?: string; main?: boolean; wide?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <PenButton
      main={main}
      wide={wide}
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      }}
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : label}
    </PenButton>
  )
}
