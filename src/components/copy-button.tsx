"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { penButton } from "@/components/pen"
import { Outline } from "@/components/scribbles"
import { Button } from "@/components/ui/button"

/** `pen`: drawn in the pen style instead ("main" = the white pen). */
export function CopyButton({ text, label = "Copy", variant = "outline", pen }: { text: string; label?: string; variant?: "outline" | "default"; pen?: "main" | "plain" }) {
  const [copied, setCopied] = useState(false)
  if (pen)
    return (
      <button
        type="button"
        className={`${penButton} h-11 px-5 text-sm`}
        onClick={async () => {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
        }}
      >
        <Outline strong={pen === "main"} />
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : label}
      </button>
    )
  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      }}
    >
      {copied ? <Check /> : <Copy />} {copied ? "Copied" : label}
    </Button>
  )
}
