import { inflateSync } from "fflate"

// Reads a .zip straight from the file, one entry at a time, so a big export (pictures and all) never has to fit in memory.
// Only the entries we ask for are read. Sizes come from the central directory, so zips made by macOS and Notion work too.

export type ZipEntry = {
  /** The full path inside the zip, e.g. "My vault/Biology/Cells.md". */
  path: string
  read: () => Promise<Uint8Array>
  /** The entry as its own file, for a zip inside the zip. */
  blob: () => Promise<Blob>
}

export class ZipError extends Error {}

const u16 = (v: DataView, at: number) => v.getUint16(at, true)
const u32 = (v: DataView, at: number) => v.getUint32(at, true)
const u64 = (v: DataView, at: number) => u32(v, at) + u32(v, at + 4) * 2 ** 32

async function bytes(blob: Blob, from: number, to: number) {
  return new Uint8Array(await blob.slice(from, to).arrayBuffer())
}

const utf8 = new TextDecoder("utf-8")

export async function readZip(blob: Blob): Promise<ZipEntry[]> {
  // The end record sits in the last 22 bytes, plus up to 64 KB of comment.
  const tailStart = Math.max(0, blob.size - 22 - 65_535)
  const tail = await bytes(blob, tailStart, blob.size)
  const tv = new DataView(tail.buffer)
  let end = -1
  for (let i = tail.length - 22; i >= 0; i--) {
    if (u32(tv, i) === 0x06054b50) {
      end = i
      break
    }
  }
  if (end < 0) throw new ZipError("Not a zip")

  let count = u16(tv, end + 10)
  let dirSize = u32(tv, end + 12)
  let dirStart = u32(tv, end + 16)

  // Zip64: the real numbers are in a bigger end record.
  if (count === 0xffff || dirSize === 0xffffffff || dirStart === 0xffffffff) {
    const loc = end - 20
    if (loc < 0 || u32(tv, loc) !== 0x07064b50) throw new ZipError("Broken zip")
    const at = u64(tv, loc + 8)
    const rec = new DataView((await bytes(blob, at, at + 56)).buffer)
    if (u32(rec, 0) !== 0x06064b50) throw new ZipError("Broken zip")
    count = u64(rec, 32)
    dirSize = u64(rec, 40)
    dirStart = u64(rec, 48)
  }

  const dir = await bytes(blob, dirStart, dirStart + dirSize)
  const dv = new DataView(dir.buffer)
  const entries: ZipEntry[] = []
  let p = 0
  for (let n = 0; n < count && p + 46 <= dir.length; n++) {
    if (u32(dv, p) !== 0x02014b50) throw new ZipError("Broken zip")
    const method = u16(dv, p + 10)
    let packed = u32(dv, p + 20)
    let size = u32(dv, p + 24)
    const nameLen = u16(dv, p + 28)
    const extraLen = u16(dv, p + 30)
    const commentLen = u16(dv, p + 32)
    let offset = u32(dv, p + 42)
    const path = utf8.decode(dir.subarray(p + 46, p + 46 + nameLen))

    // Zip64 extra field: only the values that didn't fit are there, in this order.
    let e = p + 46 + nameLen
    const extraEnd = e + extraLen
    while (e + 4 <= extraEnd) {
      const id = u16(dv, e)
      const len = u16(dv, e + 2)
      if (id === 0x0001) {
        let q = e + 4
        if (size === 0xffffffff) {
          size = u64(dv, q)
          q += 8
        }
        if (packed === 0xffffffff) {
          packed = u64(dv, q)
          q += 8
        }
        if (offset === 0xffffffff) offset = u64(dv, q)
      }
      e += 4 + len
    }
    p = extraEnd + commentLen

    if (path.endsWith("/")) continue

    // Where the data starts: after the local header, whose name and extra lengths can differ from the directory's.
    const dataStart = async () => {
      const head = new DataView((await bytes(blob, offset, offset + 30)).buffer)
      if (u32(head, 0) !== 0x04034b50) throw new ZipError("Broken zip")
      return offset + 30 + u16(head, 26) + u16(head, 28)
    }
    const read = async () => {
      const start = await dataStart()
      const raw = await bytes(blob, start, start + packed)
      if (method === 0) return raw
      if (method === 8) return inflateSync(raw, { out: new Uint8Array(size) })
      throw new ZipError("Unknown compression")
    }
    entries.push({
      path,
      read,
      blob: async () => {
        if (method !== 0) return new Blob([(await read()) as BlobPart])
        // A stored zip inside the zip is just a slice of this file: no copy.
        const start = await dataStart()
        return blob.slice(start, start + packed)
      },
    })
  }
  return entries
}
