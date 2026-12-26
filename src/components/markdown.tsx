"use client"

import { Children, Fragment, isValidElement, useState, type ReactNode } from "react"
import Link from "next/link"
import ReactMarkdown, { defaultUrlTransform, type Components, type ExtraProps } from "react-markdown"
import remarkGfm from "remark-gfm"
import remarkMath from "remark-math"
import { colour } from "@/lib/code-colour"
import { cn } from "cn"
import type { Link as MdLink, Parent, PhrasingContent, Root } from "mdast"
import { ChevronDown } from "lucide-react"
import { Formula } from "@/components/formula"
import { Mermaid } from "@/components/mermaid"

// The limits keep a line of nothing but "[" from taking minutes. A title is at most 200 characters.
const WIKI_LINK = /\[\[([^\]|]{1,200})(?:\|([^\]]{0,200}))?\]\]/g
const MISSING = "#missing-note"

/**
 * Remark plugin: turns [[Title]] / [[Title|label]] in text into links.
 * Works on text nodes only, so C++ attributes like [[nodiscard]] inside code stay untouched.
 */
function wikiLinks(linkMap: Record<string, string>, base = "/n/", noun = "note") {
  return () => (tree: Root) => {
    const walk = (node: Parent) => {
      if (node.type === "link") return
      node.children = node.children.flatMap((child) => {
        if ("children" in child) walk(child as Parent)
        if (child.type !== "text" || !child.value.includes("[[")) return [child]
        const out: PhrasingContent[] = []
        let last = 0
        for (const m of child.value.matchAll(WIKI_LINK)) {
          if (m.index > last) out.push({ type: "text", value: child.value.slice(last, m.index) })
          const title = m[1].trim().toLowerCase()
          // hasOwn: "Constructor" is a page, not JavaScript's own `constructor`.
          const id = Object.hasOwn(linkMap, title) ? linkMap[title] : undefined
          const link: MdLink = {
            type: "link",
            url: id ? `${base}${id}` : MISSING,
            title: id ? null : `No ${noun} called "${m[1].trim()}" yet`,
            children: [{ type: "text", value: (m[2] ?? m[1]).trim() }],
          }
          out.push(link)
          last = m.index + m[0].length
        }
        if (last < child.value.length) out.push({ type: "text", value: child.value.slice(last) })
        return out
      }) as Parent["children"]
    }
    walk(tree)
  }
}

/** A to-do bullet ("- [ ] …"): whether it is ticked. Null for any other bullet. */
function taskState(node: ExtraProps["node"]): boolean | null {
  const cls = node?.properties.className
  if (!node || !Array.isArray(cls) || !cls.includes("task-list-item")) return null
  // The box is the first thing in the bullet, or in its first paragraph when the list has blank lines.
  const first = node.children.find((c) => c.type === "element")
  const holder = first?.tagName === "p" ? first.children.find((c) => c.type === "element") : first
  return holder?.type === "element" && holder.tagName === "input" ? Boolean(holder.properties.checked) : false
}

/** A hidden key word: a dashed blank you tap to reveal. */
function Blank({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false)
  return (
    <button
      type="button"
      onClick={() => setShown(true)}
      aria-label={shown ? undefined : "Hidden key word. Tap to reveal."}
      className={cn(
        "mx-0.5 inline rounded-md px-1.5 font-medium transition-colors",
        shown ? "marker" : "border border-dashed border-foreground/50 bg-muted text-transparent hover:bg-foreground/10",
      )}
    >
      {children}
    </button>
  )
}

type MathNode = { type: string; value?: string; children?: MathNode[]; position?: { start: { offset?: number }; end: { offset?: number } }; data?: Record<string, unknown> }

/**
 * After remark-math: "$5 and $10" is money, not a formula (no space just inside a $, no digit right after the
 * closing $), so it goes back to text. $$…$$ inside a line is drawn on its own line.
 */
function mathRules() {
  return (tree: Root, file: { value: unknown }) => {
    const src = String(file.value)
    const walk = (node: MathNode) =>
      node.children?.forEach((child, i) => {
        if (child.type !== "inlineMath") return walk(child)
        const start = child.position?.start.offset
        const end = child.position?.end.offset
        if (start === undefined || end === undefined) return
        const raw = src.slice(start, end)
        if (raw.startsWith("$$")) child.data = { ...child.data, hProperties: { className: ["language-math", "math-display"] } }
        else if (!child.value?.trim() || /^\s|\s$/.test(child.value) || /\d/.test(src[end] ?? "")) node.children![i] = { type: "text", value: raw }
      })
    walk(tree as unknown as MathNode)
  }
}

interface Props {
  children: string
  /** title (lowercase) → note id, for [[links]]. */
  linkMap?: Record<string, string>
  /** [[links]] point at pages (/p/…) instead of notes. */
  pageLinks?: boolean
  /** "marker" draws a highlighter over **bold** words (the Out loud step). */
  mode?: "bold" | "marker"
  /** Practice: **bold** words become blanks. */
  hideKeywords?: boolean
  /** One line of text: no paragraph spacing. */
  inline?: boolean
  /**
   * A bullet with sub-bullets opens and closes: its first line is the toggle.
   * true: an arrow marks it (the Follow-ups section). "info": a small down arrow at the end of the line marks
   * that more detail is hidden; tapping the line opens it right below (the Understand step).
   */
  collapsible?: boolean | "info"
  /** Pages: $x^2$ and $$x^2$$ are drawn as formulas. */
  math?: boolean
  /** To-dos can be ticked: called with the to-do's line in the text (1 = the first line). */
  onToggleTask?: (line: number) => void
  className?: string
}

export function Markdown({ children, linkMap = {}, pageLinks = false, mode = "bold", hideKeywords = false, inline = false, collapsible = false, math = false, onToggleTask, className }: Props) {
  let order = 0
  const components: Components = {
    a({ href = "", children, title }) {
      if (href === MISSING) {
        return (
          <span title={title ?? undefined} className="cursor-help border-b border-dashed border-muted-foreground text-muted-foreground">
            {children}
          </span>
        )
      }
      if (href.startsWith("/")) return <Link href={href}>{children}</Link>
      // An email address opens the mail app; a new tab would only leave an empty page behind.
      return (
        <a href={href} target="_blank" rel="noreferrer noopener">
          {children}
        </a>
      )
    },
    strong({ children }) {
      if (hideKeywords) return <Blank>{children}</Blank>
      if (mode === "marker") {
        return (
          <strong className="marker marker-draw" style={{ animationDelay: `${150 + order++ * 150}ms` }}>
            {children}
          </strong>
        )
      }
      return <strong>{children}</strong>
    },
    pre({ children }) {
      return <>{children}</>
    },
    input({ type, checked }) {
      // Markdown only makes checkboxes (to-dos); raw HTML is off.
      if (type !== "checkbox") return null
      if (!onToggleTask) return <input type="checkbox" checked={Boolean(checked)} disabled readOnly />
      return (
        <button
          type="button"
          role="checkbox"
          aria-checked={Boolean(checked)}
          aria-label="Done"
          onClick={(e) => {
            const line = Number(e.currentTarget.closest("li")?.dataset.line)
            if (line) onToggleTask(line)
          }}
          className="task-box"
        />
      )
    },
    li({ node, children }) {
      const nested = node?.children.some((c) => c.type === "element" && (c.tagName === "ul" || c.tagName === "ol"))
      if (!collapsible || !nested) {
        const task = taskState(node)
        if (task === null) return <li>{children}</li>
        return (
          <li className={cn("task", task && "done")} data-line={node?.position?.start.line}>
            {children}
          </li>
        )
      }
      const kids = Children.toArray(children)
      const at = kids.findIndex((k) => isValidElement(k) && (k.type === "ul" || k.type === "ol"))
      if (collapsible === "info") {
        return (
          <li className="collapsible info">
            <details className="group">
              <summary>
                {kids.slice(0, at)}
                <ChevronDown
                  aria-hidden
                  className="ml-1.5 inline size-[0.9em] -translate-y-px text-muted-foreground transition-transform group-open:rotate-180 group-open:text-foreground"
                />
                <span className="sr-only">More detail</span>
              </summary>
              {kids.slice(at)}
            </details>
          </li>
        )
      }
      return (
        <li className="collapsible">
          <details>
            <summary>{kids.slice(0, at)}</summary>
            {kids.slice(at)}
          </details>
        </li>
      )
    },
    code({ className: lang, children }) {
      const text = String(children ?? "")
      const language = /language-(\w+)/.exec(lang ?? "")?.[1]
      if (math && language === "math") return <Formula tex={text.trim()} display={!lang?.includes("math-inline")} />
      if (language === "mermaid") return <Mermaid code={text.trim()} />
      // Fenced block (has a language or spans lines) vs `inline code`.
      if (language || text.includes("\n")) {
        return (
          <pre className="code-block">
            <code dangerouslySetInnerHTML={{ __html: colour(text.replace(/\n$/, "")) }} />
          </pre>
        )
      }
      return <code>{children}</code>
    },
    ...(inline ? { p: ({ children }) => <Fragment>{children}</Fragment> } : {}),
  }

  const body = (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, ...(math ? [remarkMath, mathRules] : []), pageLinks ? wikiLinks(linkMap, "/p/", "page") : wikiLinks(linkMap)]}
      components={components}
      urlTransform={(url) => (url === MISSING ? url : defaultUrlTransform(url))}
    >
      {children}
    </ReactMarkdown>
  )
  // Inline text sits inside other elements (list items, buttons), so no wrapping <div>.
  return inline ? body : <div className={cn("prose-note", className)}>{body}</div>
}

/** Plain words for reading aloud: no markdown symbols, no code blocks. */
export function speakable(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[pause\]/gi, " ")
    .replace(WIKI_LINK, (_, title: string, label?: string) => label ?? title)
    .replace(/[*_`#>|]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
}

/** The **bold** words of a markdown text. */
export function keywordsOf(markdown: string) {
  return [...markdown.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1])
}
