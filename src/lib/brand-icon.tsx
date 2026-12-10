/** The hand-drawn infinity mark, the same path as LogoMark. */
const INFINITY = "M16 9.2 C 13 3.6, 4.2 2.8, 3.4 8.6 C 2.7 14.2, 11.6 15.4, 16 9 C 20.2 2.9, 28.6 3.4, 28.7 8.8 C 28.8 14.6, 20 14.9, 16.4 8.4"

/**
 * The app icon (white infinity on black) as JSX for `ImageResponse`.
 * `padded` leaves the safe zone Android needs for "maskable" icons.
 */
export function BrandIcon({ size, padded = false }: { size: number; padded?: boolean }) {
  const width = Math.round(size * (padded ? 0.56 : 0.7))
  return (
    <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: "#111111" }}>
      <svg width={width} height={Math.round((width * 18) / 32)} viewBox="0 0 32 18" fill="none" stroke="#fafafa" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <path d={INFINITY} />
      </svg>
    </div>
  )
}
