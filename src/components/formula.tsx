"use client"

import { Fragment, useEffect, useState } from "react"
import { splitMath } from "@/lib/math"

/** One formula. KaTeX loads the first time one is shown; until then the formula shows as typed. */
export function Formula({ tex, display }: { tex: string; display: boolean }) {
  const [html, setHtml] = useState<{ tex: string; display: boolean; html: string } | null>(null)
  useEffect(() => {
    let live = true
    void import("@/components/katex-render").then(({ renderTex }) => {
      if (live) setHtml({ tex, display, html: renderTex(tex, display) })
    })
    return () => {
      live = false
    }
  }, [tex, display])
  if (!html || html.tex !== tex || html.display !== display) return <span>{display ? `$$${tex}$$` : `$${tex}$`}</span>
  return <span className={display ? "block overflow-x-auto py-2 text-center" : undefined} dangerouslySetInnerHTML={{ __html: html.html }} />
}

/** Card text with its formulas drawn. */
export function MathText({ children }: { children: string }) {
  if (!children.includes("$")) return children
  return splitMath(children).map((p, i) => <Fragment key={i}>{"text" in p ? p.text : <Formula tex={p.tex} display={p.display} />}</Fragment>)
}
