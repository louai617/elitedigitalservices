import { decodeEntities, safeUrl, stripHtml } from "./sanitize";

/** Minimal RSS/Atom reader (no dependencies). Returns plain items. */
function tag(xml, name) {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(xml);
  return m ? m[1] : "";
}
function attr(xml, name, a) {
  const m = new RegExp(`<${name}\\s[^>]*${a}=["']([^"']+)["'][^>]*/?>`, "i").exec(xml);
  return m ? decodeEntities(m[1]) : "";
}
function all(xml, name) {
  const out = [];
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "gi");
  let m;
  while ((m = re.exec(xml))) out.push(m[1]);
  return out;
}
const date = (s) => {
  const d = new Date(stripHtml(s));
  return isNaN(d) ? null : d.toISOString();
};

export function parseFeed(xml) {
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const nodes = isAtom ? all(xml, "entry") : all(xml, "item");
  return nodes.map((n) => {
    const link = isAtom ? attr(n, "link", "href") || stripHtml(tag(n, "link")) : stripHtml(tag(n, "link")) || attr(n, "link", "href");
    const item = {
      title: stripHtml(tag(n, "title")),
      url: safeUrl(link),
      snippet: stripHtml(tag(n, "description") || tag(n, "summary") || tag(n, "content:encoded") || tag(n, "content")).slice(0, 1200),
      publishedAt: date(tag(n, "pubDate") || tag(n, "published") || tag(n, "updated") || tag(n, "dc:date")),
      publisher: stripHtml(tag(n, "source")) || null,
    };
    // Google Trends extras: approximate traffic and the news behind the trend.
    const traffic = stripHtml(tag(n, "ht:approx_traffic"));
    if (traffic) {
      item.approxTraffic = traffic;
      item.news = all(n, "ht:news_item").map((ni) => ({
        title: stripHtml(tag(ni, "ht:news_item_title")),
        url: safeUrl(stripHtml(tag(ni, "ht:news_item_url"))),
        publisher: stripHtml(tag(ni, "ht:news_item_source")),
        snippet: stripHtml(tag(ni, "ht:news_item_snippet")),
      })).filter((x) => x.title);
    }
    return item;
  }).filter((i) => i.title);
}
