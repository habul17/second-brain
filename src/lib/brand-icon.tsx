/** The logo: 13 as hand-drawn tally marks (two struck groups of five, then three). Drawn in a 77×24 box. */
export const TALLY = "M2 3 C 2.8 9, 1.4 16, 2.4 21 M8 3 C 8.8 9, 7.4 16, 8.4 21 M14 3 C 14.8 9, 13.4 16, 14.4 21 M20 3 C 20.8 9, 19.4 16, 20.4 21 M-1 17 C 8 13, 16 9, 24 6 M32 3 C 32.8 9, 31.4 16, 32.4 21 M38 3 C 38.8 9, 37.4 16, 38.4 21 M44 3 C 44.8 9, 43.4 16, 44.4 21 M50 3 C 50.8 9, 49.4 16, 50.4 21 M29 17 C 38 13, 46 9, 54 6 M62 3 C 62.8 9, 61.4 16, 62.4 21 M68 3 C 68.8 9, 67.4 16, 68.4 21 M74 3 C 74.8 9, 73.4 16, 74.4 21"

/**
 * The app icon (white tally marks on black) as JSX for `ImageResponse`.
 * `padded` leaves the safe zone Android needs for "maskable" icons.
 */
export function BrandIcon({ size, padded = false }: { size: number; padded?: boolean }) {
  const width = Math.round(size * (padded ? 0.56 : 0.7))
  return (
    <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: "#111111" }}>
      <svg width={width} height={Math.round((width * 24) / 77)} viewBox="0 0 77 24" fill="none" stroke="#fafafa" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        <path d={TALLY} />
      </svg>
    </div>
  )
}
