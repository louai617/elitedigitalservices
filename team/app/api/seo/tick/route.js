import { timingSafeEqual } from "node:crypto";
import { tick } from "@/lib/seo/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 1800;

/** Called by the server's cron every 10 minutes (header x-seo-cron-secret). */
export async function POST(request) {
  const secret = process.env.SEO_CRON_SECRET || "";
  const given = request.headers.get("x-seo-cron-secret") || "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return new Response("Forbidden", { status: 403 });
  }
  const result = await tick();
  return Response.json(result);
}
