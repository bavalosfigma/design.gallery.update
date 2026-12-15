import { getPayload } from "payload";
import config from "@payload-config";
import { exchangeCursors } from "../../../../../server/figma-cursors.js";

export async function POST(request) {
  // This route is only present in the gallery's same-origin Figma Cloud build.
  const site = request.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || request.headers.get("x-gallery-cursor") !== "1" ||
      request.headers.get("content-type") !== "application/json") {
    return new Response(null, { status: 403 });
  }
  if (Number(request.headers.get("content-length")) > 4096) return new Response(null, { status: 413 });
  const body = await request.text();
  if (body.length > 4096) return new Response(null, { status: 413 });
  let update;
  try {
    update = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  const result = await exchangeCursors(await getPayload({ config }), update);
  if (!result) return new Response(null, { status: 400 });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
