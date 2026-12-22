"use client"

import { useState, type ReactNode } from "react"
import type { ReviewSession as Session } from "@/server/review"
import { ReviewSession } from "./review-session"

/**
 * The owner's Home: today's first question, ready to answer. `rest` is what Home shows when there's nothing to ask.
 * Saving an answer refreshes Home behind the question, so the round you started is kept until you leave.
 */
export function HomeReview({ session, welcomeBack, rest }: { session: Session; welcomeBack: boolean; rest: ReactNode }) {
  const [round, setRound] = useState(session.items.length > 0 ? session : null)
  if (!round && session.items.length > 0) setRound(session)
  if (!round) return rest
  return <ReviewSession session={round} mode="daily" home welcomeBack={welcomeBack} moreHref="/review?go=5" />
}
