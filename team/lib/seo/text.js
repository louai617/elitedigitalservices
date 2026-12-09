// Text helpers shared by discovery, writing and analysis. Pure functions.

const STOP_EN = new Set("a an the and or for to in of on with your you how what why when where can is are was were be been that this these those it its as at from by about into over best guide tips top new vs using use do does will would should could their they them our we us more most than then also just not no".split(" "));
const STOP_AR = new Set("في من على إلى عن مع هذا هذه ذلك التي الذي ما ماذا كيف لماذا هل أو و ثم كل بين عند قد لقد كان كانت يكون أن إن لا لم لن".split(" "));

export function tokens(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_EN.has(w) && !STOP_AR.has(w));
}

/** Order-independent fingerprint of a title, for duplicate detection. */
export const fingerprint = (text) => [...new Set(tokens(text))].sort().join(" ");

/** Jaccard similarity of two texts' token sets, 0..1. */
export function similarity(a, b) {
  const A = new Set(tokens(a)), B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / (A.size + B.size - shared);
}

/** Overlap of 5-word shingles, 0..1: catches copied passages. */
export function shingleOverlap(a, b, n = 5) {
  const sh = (t) => {
    const w = tokens(t), s = new Set();
    for (let i = 0; i + n <= w.length; i++) s.add(w.slice(i, i + n).join(" "));
    return s;
  };
  const A = sh(a), B = sh(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const x of A) if (B.has(x)) shared++;
  return shared / Math.min(A.size, B.size);
}

/** URL slug; keeps Arabic letters for Arabic articles. */
export function slugify(text, max = 70) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-{2,}/g, "-")
    .slice(0, max)
    .replace(/^-+|-+$/g, "");
}

export const isArabic = (s) => /[؀-ۿ]/.test(s || "");

export function truncateAtWord(text, max) {
  const v = String(text || "").trim();
  if (v.length <= max) return v;
  const cut = v.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.\-–]+$/, "");
}

// ---- Markdown (the subset articles use) ----------------------------------

/**
 * Parse article markdown into blocks:
 *   { type: "h2"|"h3", text }  { type: "p", text }  { type: "ul"|"ol", items }
 *   { type: "quote", text }
 * Inline syntax ([text](url), **bold**) stays in the text; renderers handle it.
 */
export function parseMarkdown(md) {
  const lines = String(md || "").replace(/\r/g, "").split("\n");
  const blocks = [];
  let para = [], list = null;
  const flushPara = () => { if (para.length) { blocks.push({ type: "p", text: para.join(" ").trim() }); para = []; } };
  const flushList = () => { if (list) { blocks.push(list); list = null; } };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    let m;
    if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) {
      flushPara(); flushList();
      const level = Math.min(Math.max(m[1].length, 2), 3); // # is reserved for the page title
      blocks.push({ type: `h${level}`, text: m[2].trim() });
    } else if ((m = /^[-*•]\s+(.*)$/.exec(line))) {
      flushPara();
      if (!list || list.type !== "ul") { flushList(); list = { type: "ul", items: [] }; }
      list.items.push(m[1].trim());
    } else if ((m = /^\d+[.)]\s+(.*)$/.exec(line))) {
      flushPara();
      if (!list || list.type !== "ol") { flushList(); list = { type: "ol", items: [] }; }
      list.items.push(m[1].trim());
    } else if ((m = /^>\s?(.*)$/.exec(line))) {
      flushPara(); flushList();
      blocks.push({ type: "quote", text: m[1] });
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara(); flushList();
  return blocks;
}

/** Plain text of markdown (links → their text, emphasis removed). */
export const plainText = (md) =>
  String(md || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export const wordCount = (md) => plainText(md).split(/\s+/).filter(Boolean).length;

/** All [text](url) links in markdown. */
export function extractLinks(md) {
  const out = [];
  const re = /(?<!!)\[([^\]]+)\]\(([^)\s]+)\)/g;
  let m;
  while ((m = re.exec(md || ""))) out.push({ text: m[1], url: m[2] });
  return out;
}

export const readingTime = (words, lang = "en") => Math.max(1, Math.round(words / (lang === "ar" ? 180 : 220)));
