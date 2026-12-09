import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Encryption for stored secrets (OAuth refresh tokens, API keys entered in the
 * dashboard). AES-256-GCM with a key derived from SEO_ENCRYPTION_KEY, which
 * lives only in the server's .env (team-setup.sh generates it).
 */
function key() {
  const raw = process.env.SEO_ENCRYPTION_KEY;
  if (!raw || raw.length < 32) return null;
  return createHash("sha256").update(raw).digest();
}

export const canEncrypt = () => !!key();

export function encrypt(value) {
  const k = key();
  if (!k) throw new Error("SEO_ENCRYPTION_KEY is not set on the server, so secrets can't be stored safely.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decrypt(payload) {
  const k = key();
  if (!k || !payload) return null;
  try {
    const [iv, tag, data] = payload.split(".").map((s) => Buffer.from(s, "base64"));
    const decipher = createDecipheriv("aes-256-gcm", k, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8"));
  } catch {
    return null; // wrong key or tampered: treat as not connected
  }
}
