"use client"

import { useEffect, useRef, useState } from "react"
import { EditorContent, useEditor, type Editor } from "@tiptap/react"
import { OrderedList, TaskItem, TaskList } from "@tiptap/extension-list"
import { TableKit } from "@tiptap/extension-table"
import { Placeholder } from "@tiptap/extensions"
import { Markdown, MarkdownManager, type MarkdownExtensionOptions } from "@tiptap/markdown"
import StarterKit from "@tiptap/starter-kit"
import { cn } from "cn"
import { fromEditor, toEditor } from "@/lib/math"
import { PageLink } from "./page-link"
import { SlashCommand } from "./slash-command"

// Plain text that looks like Markdown (headings, lists, bold, links, tables, code fences).
const LOOKS_LIKE_MARKDOWN = /(^|\n)(#{1,6} |[-*+] |\d+\. |> |```|\|.*\|)|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\n]+\)/

/** Numbered lists read by the normal Markdown rules. The editor's own reader also takes "E. coli" or "Dr. Smith" for a list, and loses the letter. */
const NumberedList = OrderedList.extend({
  markdownTokenizer: { name: "orderedList", level: "block", start: () => -1, tokenize: () => undefined },
  parseMarkdown: (token, helpers) =>
    token.type === "list" && token.ordered ? { type: "orderedList", attrs: { start: token.start || 1 }, content: helpers.parseChildren(token.items ?? []) } : [],
})

type Reader = { isUnrecognizedHtml: (html: string) => boolean }
const proto = MarkdownManager.prototype as unknown as Reader
const usual = proto.isUnrecognizedHtml
/** On a page, a tag someone wrote ("Use the <b> tag") is words: read as formatting it would vanish. <br> is a line break in a table. */
const asWords = (html: string) => !/^\s*<br\s*\/?>\s*$/i.test(html)

const Reading = Markdown.extend<MarkdownExtensionOptions & { tagsAreWords: boolean }>({
  addOptions() {
    return { ...this.parent!(), tagsAreWords: false }
  },
  onBeforeCreate(event) {
    // Every editor adds its rules to one shared reader, so it gets slower each time the writer opens: start clean.
    ;(new MarkdownManager({ extensions: [] }).instance as { setOptions: (o: object) => void }).setOptions({ extensions: null })
    // The words are read inside the next call, before there's a reader of our own to change.
    const rule = this.options.tagsAreWords ? asWords : usual
    proto.isUnrecognizedHtml = rule
    this.parent?.(event)
    proto.isUnrecognizedHtml = usual
    ;(this.editor.markdown as unknown as Reader).isUnrecognizedHtml = rule
  },
})

interface Props {
  value: string
  onChange: (markdown: string) => void
  placeholder?: string
  /** Smaller, for answers and short fields. */
  compact?: boolean
  /** No box around it: just the words (the focus writer). */
  bare?: boolean
  className?: string
  "aria-label"?: string
  /** Pages only: your page titles, so typing [[ links to one. */
  pageTitles?: string[]
}

/** The Markdown writer escapes "[" as "\\[", which would break [[Note title]] links. */
function unescapeWikiLinks(markdown: string) {
  return markdown.replace(/\\\[\\\[(.+?)\\\]\\\]/g, (_, inner: string) => `[[${inner.replace(/\\([[\]|])/g, "$1")}]]`)
}

/**
 * A Notion-style editor that reads and writes Markdown.
 * "/" opens the block menu; Markdown shortcuts (#, -, 1., >, ```, **bold**) work as you type.
 */
export function RichEditor({ value, onChange, placeholder, compact = false, bare = false, className, pageTitles, ...rest }: Props) {
  // Pages only ([[ links and formulas). The editor is made once, so this is decided once.
  const [isPage] = useState(pageTitles !== undefined)
  // The editor is created once, so it calls the latest onChange through a ref.
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  const editorRef = useRef<Editor | null>(null)
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      // Pages have no underline: Markdown has none, and "C++ and C++" would turn into one.
      StarterKit.configure({ link: { openOnClick: false, autolink: true }, orderedList: false, ...(isPage && { underline: false }) }),
      NumberedList,
      Reading.configure({ tagsAreWords: isPage }),
      // To-do lines ("- [ ] …") from pasted or imported notes. Without these the editor rejects them.
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({ placeholder: placeholder ?? "Type / for blocks, or just start writing…" }),
      SlashCommand,
      ...(isPage ? [PageLink.configure({ titles: pageTitles ?? [] })] : []),
    ],
    content: isPage ? toEditor(value) : value,
    contentType: "markdown",
    onCreate: ({ editor }) => {
      editorRef.current = editor
    },
    onUpdate: ({ editor }) => {
      const md = unescapeWikiLinks(editor.getMarkdown())
      onChangeRef.current(isPage ? fromEditor(md) : md)
    },
    editorProps: {
      // Pasting Markdown as plain text (e.g. from a terminal) turns into real headings, lists and tables.
      handlePaste: (_view, event) => {
        const html = event.clipboardData?.getData("text/html")
        const text = event.clipboardData?.getData("text/plain")
        if (html || !text || !LOOKS_LIKE_MARKDOWN.test(text) || !editorRef.current) return false
        if (editorRef.current.isActive("codeBlock")) return false
        editorRef.current.commands.insertContent(isPage ? toEditor(text) : text, { contentType: "markdown" })
        return true
      },
      attributes: {
        class: cn("tiptap prose-note", isPage && "note-page", compact ? "min-h-16!" : "min-h-40"),
        "aria-label": rest["aria-label"] ?? "Editor",
        "aria-multiline": "true",
        role: "textbox",
      },
    },
  })

  return (
    <div
      className={cn(
        !bare && "rounded-lg border bg-card px-4 py-3 transition-colors focus-within:border-foreground/40 sm:px-5 sm:py-4",
        className,
      )}
      onClick={(e) => {
        if (e.target === e.currentTarget) editor?.commands.focus("end")
      }}
    >
      {editor ? <EditorContent editor={editor} /> : <div className={compact ? "min-h-16" : "min-h-40"} />}
    </div>
  )
}
