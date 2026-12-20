"use client"

import { Children, Fragment, isValidElement, useState, type ReactNode } from "react"
import Link from "next/link"
import ReactMarkdown, { defaultUrlTransform, type Components, type ExtraProps } from "react-markdown"
import remarkGfm from "remark-gfm"
import { motion } from "motion/react"
import { highlight } from "sugar-high"
import { cn } from "cn"
import type { Link as MdLink, Parent, PhrasingContent, Root } from "mdast"
import { ChevronDown } from "lucide-react"
import { Mermaid } from "@/components/mermaid"

const WIKI_LINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g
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
          const id = linkMap[m[1].trim().toLowerCase()]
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
        "mx-0.5 inline rounded-md px-1.5 font-semibold transition-colors",
        shown ? "marker" : "border border-dashed border-foreground/50 bg-muted text-transparent hover:bg-foreground/10",
      )}
    >
      {children}
    </button>
  )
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
  /** To-dos can be ticked: called with the to-do's line in the text (1 = the first line). */
  onToggleTask?: (line: number) => void
  className?: string
}

export function Markdown({ children, linkMap = {}, pageLinks = false, mode = "bold", hideKeywords = false, inline = false, collapsible = false, onToggleTask, className }: Props) {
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
      return (
        <a href={href} target="_blank" rel="noreferrer noopener">
          {children}
        </a>
      )
    },
    strong({ children }) {
      if (hideKeywords) return <Blank>{children}</Blank>
      if (mode === "marker") {
        const delay = 0.15 + order++ * 0.15
        return (
          <motion.strong
            className="marker"
            initial={{ backgroundSize: "0% 100%" }}
            animate={{ backgroundSize: "100% 100%" }}
            transition={{ duration: 0.45, delay, ease: "easeOut" }}
          >
            {children}
          </motion.strong>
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
      if (language === "mermaid") return <Mermaid code={text.trim()} />
      // Fenced block (has a language or spans lines) vs `inline code`.
      if (language || text.includes("\n")) {
        return (
          <pre className="code-block">
            <code dangerouslySetInnerHTML={{ __html: highlight(text.replace(/\n$/, "")) }} />
          </pre>
        )
      }
      return <code>{children}</code>
    },
    ...(inline ? { p: ({ children }) => <Fragment>{children}</Fragment> } : {}),
  }

  const body = (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, pageLinks ? wikiLinks(linkMap, "/p/", "page") : wikiLinks(linkMap)]}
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
