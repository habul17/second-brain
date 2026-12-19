import { withMcpAuth } from "mcp-handler"
import { verifyApiKey } from "@/server/api-keys"
import { mcpHandler } from "@/server/mcp"
import { pagesMcpHandler } from "@/server/mcp-pages"
import { isOwner } from "@/server/owner"

// Claude connects with the key from Settings: Authorization: Bearer sb_…
// The owner gets the full notes tools; everyone else gets the pages tools.
const checked = new WeakMap<Request, string | null>()

const auth = { required: true }
const verify = async (req: Request, token?: string) => {
  const userId = checked.has(req) ? checked.get(req)! : token ? await verifyApiKey(token) : null
  if (!userId) return undefined
  return { token: token!, clientId: userId, scopes: [], extra: { userId } }
}
const ownerHandler = withMcpAuth(mcpHandler, verify, auth)
const pagesHandler = withMcpAuth(pagesMcpHandler, verify, auth)

async function handler(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
  const userId = token ? await verifyApiKey(token) : null
  checked.set(req, userId)
  return (userId && isOwner(userId) ? ownerHandler : pagesHandler)(req)
}

export { handler as GET, handler as POST, handler as DELETE }
