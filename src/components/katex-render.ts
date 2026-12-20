import katex from "katex"
import "katex/dist/katex.min.css"

/** Loaded only when a formula is on screen. A mistake in a formula shows in red instead of breaking the page. */
export const renderTex = (tex: string, display: boolean) => katex.renderToString(tex, { displayMode: display, throwOnError: false })
