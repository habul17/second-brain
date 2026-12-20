"use client"

import { forwardRef, useEffect, useImperativeHandle, useState } from "react"
import { Extension, ReactRenderer } from "@tiptap/react"
import { PluginKey } from "@tiptap/pm/state"
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from "@tiptap/suggestion"
import { FileText } from "lucide-react"
import { cn } from "cn"

interface MenuHandle {
  onKeyDown: (props: SuggestionKeyDownProps) => boolean
}

const Menu = forwardRef<MenuHandle, SuggestionProps<string, string>>(function Menu({ items, command }, ref) {
  const [active, setActive] = useState(0)
  useEffect(() => setActive(0), [items])

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (!items.length) return false
      if (event.key === "ArrowDown") setActive((a) => (a + 1) % items.length)
      else if (event.key === "ArrowUp") setActive((a) => (a - 1 + items.length) % items.length)
      else if (event.key === "Enter") command(items[active])
      else return false
      return true
    },
  }))

  if (!items.length) {
    return <div className="w-64 rounded-xl border bg-popover p-3 text-sm text-muted-foreground shadow-lg">No page with that name</div>
  }

  return (
    <div role="listbox" aria-label="Link to a page" className="z-50 grid w-64 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg">
      {items.map((title, i) => (
        <button
          key={title}
          type="button"
          role="option"
          aria-selected={i === active}
          onMouseEnter={() => setActive(i)}
          onMouseDown={(e) => {
            e.preventDefault()
            command(title)
          }}
          className={cn("flex min-h-11 items-center gap-3 rounded-lg px-2 text-left text-sm", i === active && "bg-accent")}
        >
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{title}</span>
        </button>
      ))}
    </div>
  )
})

/** The 5 titles closest to what you typed: starting with it first, then containing it. */
function closest(titles: string[], query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return titles.slice(0, 5)
  const starts = titles.filter((t) => t.toLowerCase().startsWith(q))
  const has = titles.filter((t) => !t.toLowerCase().startsWith(q) && t.toLowerCase().includes(q))
  return [...starts, ...has].slice(0, 5)
}

/** Type [[ for your pages, like Obsidian: picking one writes [[Its title]], which the page shows as a link. */
export const PageLink = Extension.create<{ titles: string[] }>({
  name: "pageLink",
  // Your page titles when the page opened.
  addOptions() {
    return { titles: [] }
  },
  addProseMirrorPlugins() {
    return [
      Suggestion<string, string>({
        editor: this.editor,
        pluginKey: new PluginKey("pageLink"),
        char: "[[",
        allowSpaces: true,
        items: ({ query }) => closest(this.options.titles, query),
        command: ({ editor, range, props: title }) => editor.chain().focus().deleteRange(range).insertContent(`[[${title}]] `).run(),
        allow: ({ editor }) => !editor.isActive("codeBlock"),
        render: () => {
          let renderer: ReactRenderer<MenuHandle, SuggestionProps<string, string>> | null = null
          let unmount: (() => void) | null = null
          return {
            onStart: (props) => {
              renderer = new ReactRenderer(Menu, { props, editor: props.editor })
              unmount = props.mount(renderer.element as HTMLElement)
            },
            onUpdate: (props) => renderer?.updateProps(props),
            onKeyDown: (props) => {
              if (props.event.key === "Escape") return false
              return renderer?.ref?.onKeyDown(props) ?? false
            },
            onExit: () => {
              unmount?.()
              renderer?.destroy()
              renderer = null
            },
          }
        },
      }),
    ]
  },
})
