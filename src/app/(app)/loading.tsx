/** Shown the moment you tap a link, while the next page loads: an empty screen, never a frozen old page. */
export default function Loading() {
  return <div aria-busy="true" aria-label="Loading" className="min-h-[50svh]" />
}
