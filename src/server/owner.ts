import "server-only"

/** The owner's account (its user id, not the email, so no personal details sit in the code). */
const OWNER_ID = "GfSjHiGhGnrHfn6YEegG9YRp9DzrymzW"

/**
 * Only the owner has the full app (notes, Out loud, Understand, reviews by note, DSA).
 * Everyone else gets the simple app: pages and folders, then cards.
 */
export function isOwner(userId: string) {
  return userId === OWNER_ID
}
