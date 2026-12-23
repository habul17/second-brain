import { isJunk, isNote, type NoteFile } from "./notes"
import { readZip, ZipError } from "./zip"

const utf8 = new TextDecoder("utf-8")
/** Old Windows apps save text as UTF-16, or in their own one-byte alphabet. */
function readText(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b)
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b)
  const text = utf8.decode(b)
  const bad = text.split("\uFFFD").length - 1
  // Mostly unreadable: it was never UTF-8. (One broken letter in a good file stays one broken letter.)
  return bad > (text.match(/[\u0080-\uFFFC]/g)?.length ?? 0) ? new TextDecoder("windows-1252").decode(b) : text
}

const isZip = (name: string) => /\.zip$/i.test(name)

export type Collected = { notes: NoteFile[]; skipped: number; zipName: string | null }

/**
 * Reads the picked files in the browser: .md and .txt files, and those inside .zip files
 * (also a zip inside the zip, like Notion's "Part 1"). Everything else is counted as skipped.
 */
export async function collect(files: File[]): Promise<Collected> {
  const notes: NoteFile[] = []
  let skipped = 0

  async function fromZip(blob: Blob, prefix: string) {
    for (const entry of await readZip(blob)) {
      const path = prefix + entry.path
      if (isJunk(path)) continue
      if (isNote(path)) notes.push({ path, text: readText(await entry.read()) })
      else if (isZip(path)) {
        // Its files go where the zip sits.
        try {
          await fromZip(await entry.blob(), path.slice(0, path.lastIndexOf("/") + 1))
        } catch (e) {
          if (!(e instanceof ZipError)) throw e
          skipped++
        }
      } else skipped++
    }
  }

  for (const file of files) {
    if (isZip(file.name)) await fromZip(file, "")
    else if (isNote(file.name)) notes.push({ path: file.name, text: readText(new Uint8Array(await file.arrayBuffer())) })
    else if (!isJunk(file.name)) skipped++
  }

  const zips = files.filter((f) => isZip(f.name))
  return { notes, skipped, zipName: zips.length === 1 && files.length === 1 ? zips[0].name : null }
}
