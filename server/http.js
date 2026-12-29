import { handleRoomRequest } from "../lib/rooms.js";

// Static sites can host the UI separately from the room server. Accept
// browser requests only from the configured site. The seat token, never
// cookies or the Origin header, authorizes access to an existing seat.
export async function roomEndpoint(request, db, siteOrigin) {
  if (new URL(request.url).pathname !== "/api/rooms") return new Response(null, { status: 404 });
  if (!siteOrigin) return handleRoomRequest(request, db);

  const origin = request.headers.get("origin");
  if (origin !== siteOrigin && (origin !== null || request.method === "OPTIONS" ||
      request.headers.get("sec-fetch-site") === "cross-site")) {
    return new Response(null, { status: 403, headers: { "Cache-Control": "no-store", Vary: "Origin" } });
  }

  const result = request.method === "OPTIONS"
    ? new Response(null, { status: 204, headers: {
        "Access-Control-Allow-Methods": "POST",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
      } })
    : await handleRoomRequest(request, db, siteOrigin);
  result.headers.append("Vary", "Origin");
  if (origin) result.headers.set("Access-Control-Allow-Origin", siteOrigin);
  return result;
}
