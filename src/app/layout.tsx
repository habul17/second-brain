import type { Metadata } from "next"
import { Lexend } from "next/font/google"
import { ThemeProvider } from "next-themes"
import { StatusBar } from "@/components/status-bar"
import { Toaster } from "@/components/ui/sonner"
import "./globals.css"

// Lexend, loaded before the page shows (no jump from the phone's font to Lexend).
const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend" })

export const metadata: Metadata = {
  title: { default: "Second Brain", template: "%s · Second Brain" },
  description: "Flashcards from your own notes. They come back before you forget.",
  appleWebApp: { capable: true, title: "Second Brain", statusBarStyle: "default" },
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={lexend.variable} suppressHydrationWarning>
      <body className="min-h-svh">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          {children}
          <Toaster position="bottom-center" />
          <StatusBar />
        </ThemeProvider>
      </body>
    </html>
  )
}
