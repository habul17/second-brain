"use client"

import { useEffect, useId, useState } from "react"
import { useTheme } from "next-themes"
import { cn } from "cn"

/**
 * Mermaid shrinks wide diagrams to any size to fit the box, which makes the text unreadable.
 * Let them shrink to 70% at most; past that the box scrolls.
 */
function readableSize(svg: string) {
  const max = svg.match(/max-width:\s*([\d.]+)px;?/)
  if (!max) return svg
  const width = Number(max[1])
  return svg.replace('width="100%"', `width="${width}"`).replace(max[0], `min-width: ${Math.round(width * 0.7)}px;`)
}

/**
 * Animate diagrams: an arrow that goes down gets its label below the line, one that goes up or across gets it above,
 * so a label never sits on its own arrow. On phones, labels on arrows going down sit beside the line instead. Edge paths and edge labels come out in the same order.
 */
function placeEdgeLabels(svg: string) {
  // Mermaid writes <br> in labels, which is not valid XML: close it, or a two-line label breaks the whole diagram.
  svg = svg.replace(/<br\s*>/gi, "<br/>")
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml")
  if (doc.querySelector("parsererror")) return svg
  const paths = [...doc.querySelectorAll(".edgePaths > path")]
  const labels = [...doc.querySelectorAll(".edgeLabels > g.edgeLabel")]
  if (!paths.length || paths.length !== labels.length) return svg
  paths.forEach((path, i) => {
    const nums = (path.getAttribute("d") ?? "").match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []
    if (nums.length < 4) return
    const dx = nums[nums.length - 2] - nums[0]
    const dy = nums[nums.length - 1] - nums[1]
    if (dy <= 4) return
    labels[i].classList.add("label-below")
    // Phones: a label on an arrow going down sits beside the line, on the side the arrow bends to.
    labels[i].classList.add(dx < -4 ? "label-left" : "label-right")
  })
  return new XMLSerializer().serializeToString(doc.documentElement)
}

/** Phones: left-to-right flowcharts read better top-to-bottom. */
function fitPhone(code: string) {
  if (!window.matchMedia("(max-width: 39.99rem)").matches) return code
  return code.replace(/^(\s*(?:graph|flowchart)\s+)(LR|RL)\b/m, "$1TD")
}

// Pen-drawn look for the Animate step: wobbly lines, but labels in the main font.
const HAND_COLOURS = {
  dark: { primaryColor: "#0b0b0c", primaryBorderColor: "#b8b9bf", primaryTextColor: "#ececea", textColor: "#ececea", lineColor: "#9b9da4", edgeLabelBackground: "#0b0b0c", actorBkg: "#0b0b0c", actorBorder: "#b8b9bf", actorTextColor: "#ececea", signalColor: "#9b9da4", signalTextColor: "#ececea" },
  light: { primaryColor: "#ffffff", primaryBorderColor: "#3f3f46", primaryTextColor: "#111111", textColor: "#111111", lineColor: "#6b6c72", edgeLabelBackground: "#ffffff", actorBkg: "#ffffff", actorBorder: "#3f3f46", actorTextColor: "#111111", signalColor: "#6b6c72", signalTextColor: "#111111" },
}

/**
 * Mermaid keeps one settings object for the whole page. Two diagrams drawing at the same time (a plain one and a
 * hand-drawn one) take each other's settings, so draw them one at a time.
 */
let drawing: Promise<unknown> = Promise.resolve()
function oneAtATime<T>(job: () => Promise<T>): Promise<T> {
  const run = drawing.then(job, job)
  drawing = run.catch(() => {})
  return run
}

/**
 * Draws a ```mermaid diagram. The library (~600 KB) loads only when a note has one.
 * `hand`: the pen-drawn look with no box around it, for the Animate step.
 */
export function Mermaid({ code, hand }: { code: string; hand?: boolean }) {
  const { resolvedTheme } = useTheme()
  const id = `mmd-${useId().replace(/:/g, "")}`
  const [svg, setSvg] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    import("mermaid")
      .then(({ default: mermaid }) =>
        oneAtATime(async () => {
          // Load the diagram's font first: labels measured in another font get cut off when it arrives.
          const sans = getComputedStyle(document.body).fontFamily
          const mono = '"JetBrains Mono Variable", monospace'
          await document.fonts.load(`16px ${hand ? sans : mono}`).catch(() => [])
          mermaid.initialize(
            hand
              ? {
                  startOnLoad: false,
                  securityLevel: "strict",
                  look: "handDrawn",
                  theme: "base",
                  themeVariables: { ...HAND_COLOURS[resolvedTheme === "dark" ? "dark" : "light"], fontSize: "15px" },
                  fontFamily: sans,
                }
              : {
                  startOnLoad: false,
                  securityLevel: "strict",
                  theme: resolvedTheme === "dark" ? "dark" : "neutral",
                  fontFamily: mono,
                },
          )
          return mermaid.render(id, fitPhone(code))
        }),
      )
      .then(({ svg }) => {
        if (!cancelled) {
          setSvg(readableSize(hand ? placeEdgeLabels(svg) : svg))
          setFailed(false)
        }
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [code, id, resolvedTheme, hand])

  if (failed) {
    return (
      <pre className="overflow-x-auto rounded-2xl border bg-muted/50 p-4 text-xs">
        <code>{code}</code>
      </pre>
    )
  }
  if (!svg) return <div className="h-40 animate-pulse rounded-2xl bg-muted" aria-label="Loading diagram" />
  return (
    <div
      className={cn("overflow-x-auto [&_svg]:block [&_svg]:h-auto [&_svg]:max-w-full", hand ? "mermaid-hand [&_svg]:mr-auto" : "[&_svg]:mx-auto rounded-2xl border bg-card p-4")}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
