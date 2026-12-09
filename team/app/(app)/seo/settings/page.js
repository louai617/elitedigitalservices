import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getSecret, getSettings } from "@/lib/seo/settings";
import { canEncrypt } from "@/lib/seo/crypto";
import { googleStatus, redirectUri } from "@/lib/seo/google";
import { listSites } from "@/lib/seo/gsc";
import { adsStatus } from "@/lib/seo/ads";
import { getServices } from "@/lib/seo/site";
import { ensureSeeded } from "@/lib/seo/jobs";
import { fmtDateTime } from "@/lib/format";
import { Badge, Card } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client-ui";
import { GeminiTest, SettingsForm } from "./SettingsForm";
import {
  addSource, chooseGscSite, deleteCategory, deleteSource, disconnectGoogleAction, removeGeminiKey, saveAdsConfig,
  saveCategory, saveGeminiKey, saveGoogleClient, saveReddit, syncGscNow, toggleSource,
} from "../actions";

export const metadata = { title: "Settings" };
const KIND = { google_trends: "Google Trends (country code)", google_news: "Google News search", rss: "RSS / Atom feed", reddit: "Reddit (subreddit)" };

export default async function SettingsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  if (!can(me, "manageSeoSettings")) {
    return <Card><p className="text-sm text-mute">Only the CEO and the project manager can change SEO settings.</p></Card>;
  }
  await ensureSeeded();
  const [s, gemini, google, ads, reddit, sources, categories, services] = await Promise.all([
    getSettings(), getSecret("gemini"), googleStatus(), adsStatus(), getSecret("reddit"),
    db.researchSource.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }] }),
    db.insightCategory.findMany({ orderBy: { sortOrder: "asc" } }),
    getServices(),
  ]);
  let sites = [], sitesError = null;
  if (google.connected) {
    try { sites = await listSites(); } catch (e) { sitesError = e.message; }
  }
  const envKey = !!process.env.GEMINI_API_KEY;
  const secure = canEncrypt();
  const telegram = !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

  return (
    <div className="space-y-8">
      {!secure && <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">SEO_ENCRYPTION_KEY isn't set on the server, so API keys and Google sign-in can't be stored. Re-run <code>team-setup.sh</code>.</p>}
      {sp.google && <p className={`rounded-xl border px-4 py-3 text-sm ${sp.google === "connected" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : "border-red-400/30 bg-red-400/10 text-red-200"}`}>{sp.google === "connected" ? "Google connected." : `Google sign-in: ${sp.google}`}</p>}

      <SettingsForm s={s} categories={categories} />

      <section id="gemini" className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Gemini API key</h2>
          <Badge tone={gemini?.apiKey || envKey ? "green" : "red"}>{gemini?.apiKey ? "Saved (encrypted)" : envKey ? "From server .env" : "Not set"}</Badge>
        </div>
        <p className="mb-3 text-xs text-mute">Create a free key at Google AI Studio (aistudio.google.com → Get API key). It's stored encrypted on the server and never sent to the browser.</p>
        <div className="flex flex-wrap items-center gap-2">
          <form action={saveGeminiKey} className="flex flex-1 gap-2"><input name="apiKey" type="password" autoComplete="off" placeholder={gemini?.apiKey ? "Replace key…" : "Paste API key"} className="input max-w-md" /><SubmitButton className="btn btn-primary btn-sm">Save</SubmitButton></form>
          {gemini?.apiKey && <form action={removeGeminiKey}><ConfirmButton message="Remove the saved Gemini key?">Remove</ConfirmButton></form>}
          {(gemini?.apiKey || envKey) && <GeminiTest />}
        </div>
      </section>

      <section id="integrations" className="space-y-4">
        <h2 className="text-lg font-semibold">Integrations</h2>
        <Card title="Google OAuth client (for Search Console & Keyword Planner)">
          <ol className="mb-4 list-decimal space-y-1 ps-5 text-xs text-mute">
            <li>Google Cloud Console → APIs & Services → enable <b>Google Search Console API</b> (and <b>Google Ads API</b> for Keyword Planner).</li>
            <li>OAuth consent screen → External → add your Google account as a test user (or publish the app).</li>
            <li>Credentials → Create OAuth client ID → Web application → Authorized redirect URI: <code className="text-bone">{redirectUri()}</code></li>
            <li>Paste the client ID and secret here.</li>
          </ol>
          <form action={saveGoogleClient} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
            <input name="clientId" placeholder={google.clientConfigured ? "Client ID (saved — paste to replace)" : "Client ID"} className="input" />
            <input name="clientSecret" type="password" autoComplete="off" placeholder="Client secret" className="input" />
            <SubmitButton className="btn btn-primary">Save</SubmitButton>
          </form>
        </Card>

        <Card title="Google Search Console" action={<Badge tone={google.connected ? "green" : "slate"}>{google.connected ? `Connected${google.account ? ` · ${google.account}` : ""}` : "Not connected"}</Badge>}>
          {!google.clientConfigured ? <p className="text-sm text-mute">Save the OAuth client above first.</p> : !google.connected ? (
            <div className="flex flex-wrap gap-2">
              <a href="/api/seo/google/connect" className="btn btn-primary">Connect Search Console</a>
              <a href="/api/seo/google/connect?ads=1" className="btn btn-ghost">Connect with Keyword Planner access too</a>
            </div>
          ) : (
            <div className="space-y-3">
              {sitesError ? <p className="text-sm text-red-300">{sitesError}</p> : (
                <form action={chooseGscSite} className="flex flex-wrap gap-2">
                  <select name="site" defaultValue={s.gscSiteUrl} className="input max-w-md"><option value="" disabled>Choose the property…</option>{sites.map((u) => <option key={u} value={u}>{u}</option>)}</select>
                  <SubmitButton className="btn btn-primary btn-sm">Use this property</SubmitButton>
                </form>
              )}
              {sites.length === 0 && !sitesError && <p className="text-xs text-mute">No verified properties in this Google account. Verify elitemedia.qa in Search Console first.</p>}
              <div className="flex flex-wrap gap-2">
                {s.gscSiteUrl && <form action={syncGscNow}><SubmitButton className="btn btn-ghost btn-sm">Sync now</SubmitButton></form>}
                {!google.hasAdsScope && <a href="/api/seo/google/connect?ads=1" className="btn btn-ghost btn-sm">Add Keyword Planner access</a>}
                <form action={disconnectGoogleAction}><ConfirmButton message="Disconnect Google?" className="btn btn-ghost btn-sm">Disconnect</ConfirmButton></form>
              </div>
              <p className="text-xs text-mute">Synced daily after the scheduled run. Search Console reports your own clicks, impressions, CTR and positions — not search volume.</p>
            </div>
          )}
        </Card>

        <Card title="Google Ads Keyword Planner (real search volumes)" action={<Badge tone={ads.ready ? "green" : "slate"}>{ads.ready ? "Ready" : "Not ready"}</Badge>}>
          <p className="mb-3 text-xs text-mute">Needs a Google Ads account, an <b>approved developer token</b> (Ads → Tools → API Center; basic access requires Google's approval) and Google connected with Keyword Planner access. Until then, topics show search volume as “not available”.{ads.missing.length > 0 && <> Missing: {ads.missing.join(", ")}.</>}</p>
          <form action={saveAdsConfig} className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
            <input name="developerToken" type="password" autoComplete="off" placeholder={ads.developerToken ? "Developer token (saved)" : "Developer token"} className="input" />
            <input name="customerId" defaultValue={ads.customerId || ""} placeholder="Customer ID 123-456-7890" className="input" />
            <input name="loginCustomerId" defaultValue={ads.loginCustomerId || ""} placeholder="Manager ID (optional)" className="input" />
            <SubmitButton className="btn btn-primary">Save</SubmitButton>
          </form>
        </Card>

        <Card title="Reddit (community discussions)" action={<Badge tone={reddit?.clientId ? "green" : "slate"}>{reddit?.clientId ? "Configured" : "Off"}</Badge>}>
          <p className="mb-3 text-xs text-mute">Uses Reddit's official API. Create a “script” app at reddit.com/prefs/apps, paste its ID and secret, then enable the Reddit sources below.</p>
          <form action={saveReddit} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
            <input name="clientId" placeholder={reddit?.clientId ? "App ID (saved)" : "App ID"} className="input" />
            <input name="clientSecret" type="password" autoComplete="off" placeholder="Secret" className="input" />
            <SubmitButton className="btn btn-primary">Save</SubmitButton>
          </form>
        </Card>

        <Card title="Notifications">
          <p className="text-sm text-mute">{telegram ? "Failed jobs are sent to your Telegram (the same bot as the website's contact form)." : "Telegram isn't configured for the team app; failures show on the dashboard and in the automation log. team-setup.sh copies the website's Telegram settings."}</p>
        </Card>
      </section>

      <section id="sources">
        <Card title="Research sources" bodyClass="">
          <ul className="divide-y divide-line">
            {sources.map((src) => (
              <li key={src.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <span className={`h-2 w-2 rounded-full ${!src.enabled ? "bg-mute/40" : src.lastError ? "bg-red-400" : src.lastFetchedAt ? "bg-emerald-400" : "bg-gold"}`} />
                <div className="min-w-0 flex-1">
                  <p className={src.enabled ? "" : "text-mute"}>{src.name}</p>
                  <p className="truncate text-xs text-mute">{KIND[src.kind]}: {src.value}{src.lastFetchedAt && ` · ${fmtDateTime(src.lastFetchedAt)} · ${src.lastError ? `error: ${src.lastError}` : `${src.lastCount} items`}`}</p>
                </div>
                <form action={toggleSource}><input type="hidden" name="id" value={src.id} /><input type="hidden" name="enabled" value={String(!src.enabled)} /><button className="btn btn-ghost btn-sm">{src.enabled ? "Disable" : "Enable"}</button></form>
                <form action={deleteSource}><input type="hidden" name="id" value={src.id} /><ConfirmButton message={`Remove ${src.name}?`}>Remove</ConfirmButton></form>
              </li>
            ))}
          </ul>
          <form action={addSource} className="grid gap-2 border-t border-line p-5 md:grid-cols-[1fr_1fr_2fr_auto]">
            <select name="kind" className="input">{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <input name="name" required placeholder="Name" className="input" />
            <input name="value" required placeholder="Feed URL, search query, country code or subreddit" className="input" />
            <SubmitButton className="btn btn-primary">Add source</SubmitButton>
          </form>
        </Card>
      </section>

      <section id="categories">
        <Card title="Content categories" bodyClass="">
          <ul className="divide-y divide-line">
            {categories.map((c) => (
              <li key={c.id} className="px-5 py-3">
                <details>
                  <summary className="flex cursor-pointer list-none items-center gap-3 text-sm">
                    <span className={`h-2 w-2 rounded-full ${c.enabled ? "bg-emerald-400" : "bg-mute/40"}`} />
                    <span className="flex-1">{c.name} {c.nameAr && <span className="text-mute" dir="rtl">· {c.nameAr}</span>}</span>
                    <span className="text-xs text-mute">{c.themes.length} themes · {c.services.length} service link(s)</span>
                  </summary>
                  <CategoryForm c={c} services={services} />
                </details>
              </li>
            ))}
          </ul>
          <div className="border-t border-line p-5">
            <p className="mb-2 text-sm font-semibold">Add a category</p>
            <CategoryForm services={services} />
          </div>
        </Card>
      </section>
    </div>
  );
}

function CategoryForm({ c, services }) {
  return (
    <div className="mt-3">
      <form action={saveCategory} className="grid gap-3 md:grid-cols-2">
        {c && <input type="hidden" name="id" value={c.id} />}
        <input name="name" required defaultValue={c?.name} placeholder="Name" className="input" />
        <input name="nameAr" defaultValue={c?.nameAr || ""} placeholder="Arabic name" dir="rtl" className="input" />
        <input name="slug" defaultValue={c?.slug || ""} placeholder="URL slug (from name)" className="input" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={c ? c.enabled : true} className="accent-[#EAB877]" />Enabled</label>
        <textarea name="themes" rows={3} defaultValue={c?.themes.join("\n") || ""} placeholder="Themes, one per line — guides research and scoring" className="input md:col-span-2" />
        <div className="md:col-span-2"><p className="mb-1 text-xs text-mute">Service pages articles in this category link to</p><div className="flex flex-wrap gap-2">{services.map((s) => <label key={s.slug} className="flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs has-[:checked]:border-gold/60"><input type="checkbox" name="services" value={s.slug} defaultChecked={c?.services.includes(s.slug)} className="accent-[#EAB877]" />{s.title}</label>)}</div></div>
        <div className="flex gap-2 md:col-span-2"><SubmitButton className="btn btn-primary btn-sm">{c ? "Save category" : "Add category"}</SubmitButton></div>
      </form>
      {c && <form action={deleteCategory} className="mt-2"><input type="hidden" name="id" value={c.id} /><ConfirmButton message={`Delete ${c.name}? Its articles stay, without a category.`}>Delete category</ConfirmButton></form>}
    </div>
  );
}
