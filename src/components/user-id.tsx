"use client"

import { createContext, useContext, type ReactNode } from "react"

/** Who is signed in, for things kept on the phone (recent pages, saver news): each account keeps its own. */
const UserIdContext = createContext("")

export function UserIdProvider({ id, children }: { id: string; children: ReactNode }) {
  return <UserIdContext.Provider value={id}>{children}</UserIdContext.Provider>
}

export const useUserId = () => useContext(UserIdContext)
