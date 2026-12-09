import { parseMarkdown } from "@/lib/seo/text";

/** Inline: [text](url) and **bold**, rendered as elements — never as raw HTML. */
export function Inline({ text, siteUrl = "" }) {
  const out = [];
  const re = /(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*([^*]+)\*\*)/g;
  let last = 0, m, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) {
      const href = m[3].startsWith("/") ? `${siteUrl}${m[3]}` : m[3];
      const ext = !m[3].startsWith("/");
      out.push(<a key={k++} href={href} target="_blank" rel={ext ? "noopener noreferrer nofollow" : undefined} className={ext ? "text-sky-300 underline underline-offset-2" : "text-gold underline underline-offset-2"}>{m[2]}</a>);
    } else out.push(<strong key={k++} className="font-semibold text-bone">{m[5]}</strong>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Article preview in the dashboard (the website has its own styled renderer). */
export default function Markdown({ body, siteUrl, dir = "ltr" }) {
  return (
    <div dir={dir} className="space-y-4 text-[15px] leading-relaxed text-mute">
      {parseMarkdown(body).map((b, i) => {
        if (b.type === "h2") return <h2 key={i} className="pt-4 text-xl font-bold text-bone">{b.text}</h2>;
        if (b.type === "h3") return <h3 key={i} className="pt-2 text-lg font-semibold text-bone">{b.text}</h3>;
        if (b.type === "ul" || b.type === "ol") {
          const L = b.type;
          return <L key={i} className={`space-y-1.5 ps-5 ${L === "ul" ? "list-disc" : "list-decimal"} marker:text-gold`}>{b.items.map((it, j) => <li key={j}><Inline text={it} siteUrl={siteUrl} /></li>)}</L>;
        }
        if (b.type === "quote") return <blockquote key={i} className="border-s-2 border-gold ps-4 italic">{b.text}</blockquote>;
        return <p key={i}><Inline text={b.text} siteUrl={siteUrl} /></p>;
      })}
    </div>
  );
}
