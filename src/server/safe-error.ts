import "server-only"
import { DrizzleQueryError } from "drizzle-orm/errors"

/**
 * A failed save's error repeats every word that was being saved. This keeps only the database's reason,
 * so nobody's pages end up in the server's log. Any other error passes through as it is.
 */
export function withoutWords(e: unknown) {
  if (!(e instanceof DrizzleQueryError)) return e
  const cause = e.cause as { code?: string; message?: string } | undefined
  return new Error(`The database refused a save: ${cause?.code ?? ""} ${cause?.message ?? "unknown reason"}`)
}
