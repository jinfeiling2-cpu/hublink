import { readPublication } from "@/db/store";
import { buildPublicContext } from "@/domain/public-context";
import { publicSiteUrl } from "@/content/profile";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const requestedUrl = new URL(request.url);
  // Next's bind address can be 0.0.0.0; links should use the visitor's host.
  const host = request.headers.get("host");
  if (host) requestedUrl.host = host;
  const snapshot = readPublication();
  const context = buildPublicContext(
    snapshot.nodes,
    snapshot.edges,
    publicSiteUrl() || requestedUrl.origin,
    snapshot,
  );
  return Response.json(context, {
    headers: { "Cache-Control": "no-store", "X-Publication-Version": context.publicationVersion },
  });
}
