import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Second Brain",
    short_name: "Brain",
    description: "Everything you learn, saved, searchable, and reviewed so you never forget it.",
    start_url: "/",
    display: "standalone",
    background_color: "#161616",
    theme_color: "#161616",
    icons: [
      { src: "/icons/192?v=3", sizes: "192x192", type: "image/png" },
      { src: "/icons/512?v=3", sizes: "512x512", type: "image/png" },
      { src: "/icons/512?maskable&v=3", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Start review", url: "/review" }],
    // Android: Second Brain shows in other apps' Share menu; what you share becomes a new page.
    share_target: { action: "/share", method: "GET", params: { title: "title", text: "text", url: "url" } },
  }
}
