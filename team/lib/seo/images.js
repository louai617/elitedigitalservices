import "server-only";
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { isArabic } from "./text";

/**
 * Article covers: an on-brand 1200×630 PNG per article, generated locally (no
 * paid image API). Saved to the website's media folder, which nginx serves at
 * elitemedia.qa/media/insights/. The AI also writes an image prompt, stored
 * with the article, for anyone who wants to commission a custom illustration.
 */
export const MEDIA_DIR = path.resolve(process.env.INSIGHTS_MEDIA_DIR || "./insights-media");
export const PUBLIC_PREFIX = "/media/insights/";

const INK = "#0A0A0C", BONE = "#F6F4F0";
const PALETTES = [["#12202E", "#EAB877"], ["#1D1A10", "#EAB877"], ["#0E2620", "#FFCC87"], ["#241426", "#EAB877"], ["#2A1A12", "#FFCC87"], ["#10243A", "#EAB877"]];
const hash = (t) => { let h = 2166136261; for (const c of t) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return Math.abs(h); };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function wrap(title, max = 26, lines = 3) {
  const out = []; let line = "";
  for (const w of title.split(/\s+/)) {
    if ((line + " " + w).trim().length > max && line) { out.push(line.trim()); line = w; if (out.length === lines) break; }
    else line = `${line} ${w}`.trim();
  }
  if (out.length < lines && line) out.push(line);
  if (out.join(" ").length < title.length) out[out.length - 1] = out[out.length - 1].replace(/[,.;:]$/, "") + "…";
  return out;
}

export function coverSvg({ slug, title, label }) {
  const seed = hash(slug);
  const [mid, accent] = PALETTES[seed % PALETTES.length];
  const rtl = isArabic(title);
  const x = rtl ? 1128 : 72, anchor = rtl ? "end" : "start";
  const arcs = Array.from({ length: 4 }, (_, i) => {
    const r = 160 + ((seed >> (i * 3)) % 220), cx = (rtl ? 300 : 900) + ((seed >> (i * 2)) % 300), cy = 120 + ((seed >> (i * 4)) % 420);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${accent}" stroke-opacity="${0.06 + i * 0.03}" stroke-width="1.5"/>`;
  }).join("");
  const bx = rtl ? 1102 : 72, mark = rtl
    ? `<path d="M${bx + 26} 110 V84 H${bx}" fill="none" stroke="${BONE}" stroke-width="5"/><circle cx="${bx - 16}" cy="86" r="5" fill="${accent}"/>`
    : `<path d="M${bx} 110 V84 H${bx + 26}" fill="none" stroke="${BONE}" stroke-width="5"/><circle cx="${bx + 42}" cy="86" r="5" fill="${accent}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="g" gradientTransform="rotate(${seed % 360} .5 .5)"><stop offset="0" stop-color="${INK}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#g)"/>${arcs}${mark}
<text x="${x}" y="152" text-anchor="${anchor}" font-family="DejaVu Sans,Noto Sans,Noto Naskh Arabic,Helvetica,Arial,sans-serif" font-size="22" letter-spacing="${rtl ? 0 : 5}" fill="${accent}">${esc(String(label || "").toUpperCase())}</text>
${wrap(title, rtl ? 30 : 26).map((l, i) => `<text x="${x}" y="${262 + i * 74}" text-anchor="${anchor}" ${rtl ? 'direction="rtl"' : ""} font-family="DejaVu Sans,Noto Sans,Noto Naskh Arabic,Helvetica,Arial,sans-serif" font-size="${rtl ? 54 : 60}" font-weight="700" fill="#f9fafb">${esc(l)}</text>`).join("\n")}
<text x="72" y="556" font-family="DejaVu Sans,Noto Sans,Noto Naskh Arabic,Helvetica,Arial,sans-serif" font-size="22" font-weight="700" letter-spacing="6" fill="${BONE}">ELITE</text>
<text x="72" y="580" font-family="DejaVu Sans,Noto Sans,Noto Naskh Arabic,Helvetica,Arial,sans-serif" font-size="13" letter-spacing="7" fill="${accent}">MEDIA SOLUTIONS</text>
</svg>`;
}

/** Write the cover; returns its public path. PNG (for social previews) when sharp is available. */
export async function createCover(article, label) {
  await mkdir(MEDIA_DIR, { recursive: true });
  const svg = coverSvg({ slug: article.slug, title: article.title, label });
  const base = `${article.slug.replace(/[^\p{L}\p{N}-]/gu, "").slice(0, 80) || "article"}-${hash(article.title).toString(36)}`;
  try {
    const sharp = (await import("sharp")).default;
    await writeFile(path.join(MEDIA_DIR, `${base}.png`), await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer());
    return `${PUBLIC_PREFIX}${base}.png`;
  } catch {
    await writeFile(path.join(MEDIA_DIR, `${base}.svg`), svg, "utf8");
    return `${PUBLIC_PREFIX}${base}.svg`;
  }
}
