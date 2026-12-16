import { forbidden, getSessionUser, unauthorized } from "@/lib/server/session";
import { searchWeb } from "@/lib/server/web-search";

// GET /api/search?q=… — MD-only general web search.
// Powers the built-in browser: native, ad-free result cards.
export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "MD") {
    return forbidden("The built-in browser is reserved for the MD.");
  }

  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return Response.json({ hits: [], provider: "none" });

  try {
    const result = await searchWeb(q, 8);
    return Response.json(result);
  } catch {
    return Response.json({ hits: [], provider: "none" });
  }
}
