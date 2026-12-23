/** Where to go after logging in: a plain address inside this app (the same letters Better Auth allows), never another website. */
export const nextPath = (raw: unknown) =>
  typeof raw === "string" && /^\/(?![/\\]|.*\/\/)[\w\-.+/@]*(\?[\w\-.+/=&%@]*)?$/.test(raw) ? raw : "/"

/** The link to Log in or Sign up that remembers where you were going. */
export const withNext = (path: "/login" | "/signup", next: string) => (next === "/" ? path : `${path}?next=${encodeURIComponent(next)}`)
