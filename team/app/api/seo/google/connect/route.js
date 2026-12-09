import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { authUrl } from "@/lib/seo/google";

/** Start Google sign-in (Search Console, optionally Keyword Planner). */
export async function GET(request) {
  const me = await requireUser();
  if (!can(me, "manageSeoSettings")) return new Response("Forbidden", { status: 403 });
  const state = randomBytes(24).toString("base64url");
  (await cookies()).set("ems_google_state", state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/api/seo/google" });
  const ads = new URL(request.url).searchParams.get("ads") === "1";
  redirect(await authUrl(state, { ads }));
}
