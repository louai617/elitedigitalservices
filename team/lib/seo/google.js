import "server-only";
import { deleteSecret, getSecret, googleClient, setSecret } from "./settings";

/**
 * Google OAuth for Search Console (read-only) and, optionally, the Google Ads
 * Keyword Planner. The refresh token is stored encrypted; access tokens are
 * short-lived and kept in memory only.
 */
export const SCOPES = {
  gsc: "https://www.googleapis.com/auth/webmasters.readonly",
  ads: "https://www.googleapis.com/auth/adwords",
};
const OAUTH = () => process.env.GOOGLE_OAUTH_BASE || "https://oauth2.googleapis.com";
const ACCOUNTS = () => process.env.GOOGLE_ACCOUNTS_BASE || "https://accounts.google.com";
export const redirectUri = () => `${(process.env.TEAM_PUBLIC_URL || "https://team.elitemedia.qa").replace(/\/$/, "")}/api/seo/google/callback`;

export async function authUrl(state, { ads = false } = {}) {
  const { clientId } = await googleClient();
  if (!clientId) throw new Error("Add the Google OAuth client ID and secret first.");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: [SCOPES.gsc, ...(ads ? [SCOPES.ads] : []), "openid", "email"].join(" "),
    access_type: "offline",
    prompt: "consent", // always return a refresh token
    include_granted_scopes: "true",
    state,
  });
  return `${ACCOUNTS()}/o/oauth2/v2/auth?${params}`;
}

export async function exchangeCode(code) {
  const { clientId, clientSecret } = await googleClient();
  const res = await fetch(`${OAUTH()}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri(), grant_type: "authorization_code" }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.refresh_token) throw new Error(`Google sign-in failed: ${data.error_description || data.error || res.status}`);
  let account = null;
  if (data.id_token) {
    try {
      account = JSON.parse(Buffer.from(data.id_token.split(".")[1], "base64url").toString()).email || null;
    } catch {}
  }
  const scopes = String(data.scope || "").split(" ").filter(Boolean);
  await setSecret("google", { refreshToken: data.refresh_token }, { account, scopes });
  tokenCache = { value: data.access_token, until: Date.now() + (data.expires_in - 60) * 1000 };
  return { account, scopes };
}

let tokenCache = { value: null, until: 0 };
export async function accessToken() {
  if (tokenCache.value && Date.now() < tokenCache.until) return tokenCache.value;
  const creds = await getSecret("google");
  if (!creds?.refreshToken) throw new Error("Google isn't connected.");
  const { clientId, clientSecret } = await googleClient();
  const res = await fetch(`${OAUTH()}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: creds.refreshToken, client_id: clientId, client_secret: clientSecret, grant_type: "refresh_token" }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (data.error === "invalid_grant") await deleteSecret("google"); // revoked: show as disconnected
    throw new Error(`Google token refresh failed: ${data.error_description || data.error || res.status}`);
  }
  tokenCache = { value: data.access_token, until: Date.now() + (data.expires_in - 60) * 1000 };
  return tokenCache.value;
}

export async function googleStatus() {
  const [creds, client] = await Promise.all([getSecret("google"), googleClient()]);
  return {
    clientConfigured: !!(client.clientId && client.clientSecret),
    connected: !!creds?.refreshToken,
    account: creds?._account || null,
    scopes: creds?._scopes || [],
    hasAdsScope: (creds?._scopes || []).includes(SCOPES.ads),
    connectedAt: creds?._connectedAt || null,
  };
}

export async function disconnectGoogle() {
  tokenCache = { value: null, until: 0 };
  await deleteSecret("google");
}
