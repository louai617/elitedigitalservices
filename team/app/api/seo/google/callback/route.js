import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { exchangeCode } from "@/lib/seo/google";
import { log } from "@/lib/seo/log";

export async function GET(request) {
  const me = await requireUser();
  if (!can(me, "manageSeoSettings")) return new Response("Forbidden", { status: 403 });
  const url = new URL(request.url);
  const jar = await cookies();
  const expected = jar.get("ems_google_state")?.value;
  jar.delete("ems_google_state");
  if (url.searchParams.get("error")) redirect(`/seo/settings?google=${encodeURIComponent(url.searchParams.get("error"))}`);
  if (!expected || url.searchParams.get("state") !== expected) redirect("/seo/settings?google=state_mismatch");
  let target = "/seo/settings?google=connected#integrations";
  try {
    const { account } = await exchangeCode(url.searchParams.get("code"));
    await log(null, "info", `Google connected by ${me.name}${account ? ` (${account})` : ""}`);
  } catch (e) {
    target = `/seo/settings?google=${encodeURIComponent(e.message)}#integrations`;
  }
  redirect(target);
}
