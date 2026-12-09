import Link from 'next/link';
import { linkifyParagraph } from '@/lib/blog/internal-links';
import { inlineTokens, parseMarkdown } from '@/lib/blog/markdown';

/** Inline Markdown → elements. Internal links use client navigation; sources open in a new tab. */
function Inline({ text }) {
  return inlineTokens(text).map((t, i) => {
    if (t.type === 'bold') return <strong key={i} className="font-semibold text-foreground">{t.text}</strong>;
    if (t.type === 'link') {
      if (t.href.startsWith('/')) {
        return <Link key={i} href={t.href} className="font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary">{t.text}</Link>;
      }
      return (
        <a key={i} href={t.href} target="_blank" rel="noopener noreferrer" className="text-foreground underline decoration-white/30 underline-offset-4 transition-colors hover:text-primary hover:decoration-primary">
          {t.text}
        </a>
      );
    }
    return <span key={i}>{t.text}</span>;
  });
}

const P = 'mb-6 leading-[1.85] text-muted-foreground';

/**
 * Renders an article from data — never raw HTML. SEO-engine articles carry
 * Markdown (`body`); older articles carry `sections`.
 */
export default function ArticleBody({ article, links = [] }) {
  if (article.body) {
    return (
      <div className="article-body text-[1.0625rem] sm:text-lg">
        {parseMarkdown(article.body).map((b, i) => {
          if (b.type === 'h2') return <h2 key={i} id={b.id} className="mb-5 mt-14 scroll-mt-28 text-2xl font-semibold leading-snug text-foreground sm:text-[1.9rem]">{b.text}</h2>;
          if (b.type === 'h3') return <h3 key={i} id={b.id} className="mb-4 mt-9 scroll-mt-28 text-xl font-semibold text-foreground">{b.text}</h3>;
          if (b.type === 'ul' || b.type === 'ol') {
            const L = b.type;
            return (
              <L key={i} className={`mb-7 space-y-3 ps-6 ${L === 'ul' ? 'list-disc' : 'list-decimal'} marker:text-primary`}>
                {b.items.map((item, j) => <li key={j} className="ps-1 leading-[1.75] text-muted-foreground"><Inline text={item} /></li>)}
              </L>
            );
          }
          if (b.type === 'quote') return <blockquote key={i} className="my-8 border-s-2 border-primary ps-5 text-lg italic text-foreground/90"><Inline text={b.text} /></blockquote>;
          return <p key={i} className={i === 0 ? 'mb-6 text-lg leading-[1.8] text-foreground/90 sm:text-xl' : P}><Inline text={b.text} /></p>;
        })}
      </div>
    );
  }

  // Older, section-based articles.
  const alreadyLinked = new Set();
  const para = (text, key) => (
    <p key={key} className={P}>
      {linkifyParagraph(text, links, alreadyLinked).map((part, i) =>
        part.href ? <Link key={i} href={part.href} className="text-primary underline underline-offset-4 hover:text-primary/80">{part.text}</Link> : <span key={i}>{part.text}</span>
      )}
    </p>
  );
  return (
    <div className="text-[1.0625rem] sm:text-lg">
      {article.intro && para(article.intro, 'intro')}
      {(article.sections || []).map((section, index) => (
        <section key={index} className="mt-12">
          <h2 id={`section-${index + 1}`} className="mb-5 scroll-mt-28 text-2xl font-semibold text-foreground sm:text-3xl">{section.heading}</h2>
          {section.paragraphs.map((text, i) => para(text, `${index}-${i}`))}
          {section.list.length > 0 && (
            <ul className="mb-6 space-y-2.5 ps-6">
              {section.list.map((item, i) => <li key={i} className="list-disc leading-[1.75] text-muted-foreground marker:text-primary">{item}</li>)}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

/** Headings for the table of contents, from either article shape. */
export function articleOutline(article) {
  if (article.body) return parseMarkdown(article.body).filter((b) => b.type === 'h2' || b.type === 'h3').map((b) => ({ id: b.id, text: b.text, level: b.type === 'h2' ? 2 : 3 }));
  return (article.sections || []).map((s, i) => ({ id: `section-${i + 1}`, text: s.heading, level: 2 }));
}
