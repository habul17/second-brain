/**
 * Where you stopped reading a note, kept on this device (localStorage), so Home can offer "Continue reading".
 * Saved by the note page on every part; cleared when the note is finished.
 */
export interface ReadingSpot {
  /** The account it belongs to: another account on this device never sees it. */
  userId: string
  noteId: string
  title: string
  part: number
  minutesLeft: number
}

const KEY = "sb:reading-spot"
const listeners = new Set<() => void>()
let cache: { raw: string | null; value: ReadingSpot | null } = { raw: null, value: null }

function read(): ReadingSpot | null {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return null
  }
  if (raw === cache.raw) return cache.value
  let value: ReadingSpot | null = null
  try {
    value = raw ? (JSON.parse(raw) as ReadingSpot) : null
  } catch {
    value = null
  }
  cache = { raw, value }
  return value
}

function write(spot: ReadingSpot | null) {
  try {
    if (spot) localStorage.setItem(KEY, JSON.stringify(spot))
    else localStorage.removeItem(KEY)
  } catch {
    // Private mode or storage blocked: Home just won't offer "Continue reading".
  }
  listeners.forEach((l) => l())
}

export const readingSpot = {
  get: read,
  save: (spot: ReadingSpot) => write(spot),
  /** Forget the spot, but only if it belongs to this note. */
  clear: (noteId: string) => {
    if (read()?.noteId === noteId) write(null)
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    window.addEventListener("storage", listener)
    return () => {
      listeners.delete(listener)
      window.removeEventListener("storage", listener)
    }
  },
}
