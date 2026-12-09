import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ArrowUpRight } from 'lucide-react';
import { getArticle, getPublishedArticles } from '@/lib/blog/source';
import { planInternalLinks } from '@/lib/blog/internal-links';
import { articleCta, relatedServices, UI } from '@/lib/blog/cta';
import { plainText } from '@/lib/blog/markdown';
import { canOptimise } from '@/lib/image-hosts';
import { site } from '@/lib/site-config';
import ArticleBody, { articleOutline } from '@/components/blog/ArticleBody';
import ArticleCard from '@/components/blog/ArticleCard';
import ShareButtons from '@/components/blog/ShareButtons';
import TableOfContents from '@/components/blog/TableOfContents';
import Footer from '@/components/sections/footer';

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await getPublishedArticles()).map((a) => ({ slug: a.slug }));
}

const abs = (src) => (!src ? site.ogImage.startsWith('http') ? site.ogImage : `${site.url}${site.ogImage}` : src.startsWith('http') ? src : `${site.url}${src}`);
const urlFor = (slug) => `${site.url}/blog/${encodeURIComponent(slug)}`;

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const a = await getArticle(decodeURIComponent(slug));
  if (!a) return { title: 'Article not found', robots: { index: false } };
  const image = abs(a.image);
  const languages = Object.fromEntries([[a.language, `/blog/${encodeURIComponent(a.slug)}`], ...(a.translations || []).map((t) => [t.language, `/blog/${encodeURIComponent(t.slug)}`])]);
  return {
    title: { absolute: `${a.seoTitle || a.title} | ${site.shortName}` },
    description: a.seoDescription || a.excerpt,
    keywords: a.keywords,
    authors: [{ name: a.author || site.name }],
    alternates: {
      canonical: `/blog/${encodeURIComponent(a.slug)}`,
      ...(a.translations?.length && { languages: { ...languages, 'x-default': languages.en || languages[a.language] } }),
    },
    openGraph: {
      type: 'article',
      url: urlFor(a.slug),
      title: a.ogTitle || a.seoTitle || a.title,
      description: a.ogDescription || a.seoDescription || a.excerpt,
      siteName: site.name,
      locale: a.language === 'ar' ? 'ar_QA' : 'en_QA',
      publishedTime: a.publishedAt,
      modifiedTime: a.updatedAt || a.publishedAt,
      authors: [a.author || site.name],
      section: a.categoryName,
      tags: a.tags,
      images: [{ url: image, width: 1200, height: 630, alt: a.imageAlt || a.title }],
    },
    twitter: { card: 'summary_large_image', title: a.ogTitle || a.seoTitle || a.title, description: a.ogDescription || a.seoDescription || a.excerpt, images: [image] },
  };
}

const date = (v, lang) => (v ? new Date(v).toLocaleDateString(lang === 'ar' ? 'ar-QA' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const shared = (a, b) => (a.keywords || []).filter((k) => (b.keywords || []).some((x) => x.toLowerCase() === k.toLowerCase())).length;

export default async function ArticlePage({ params }) {
  const { slug } = await params;
  const article = await getArticle(decodeURIComponent(slug));
  if (!article) notFound();

  const lang = article.language === 'ar' ? 'ar' : 'en';
  const t = UI[lang];
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const all = await getPublishedArticles();
  const links = article.body ? [] : planInternalLinks(article, all);
  const related = all
    .filter((a) => a.slug !== article.slug && a.language === article.language)
    .map((a) => ({ a, score: shared(a, article) * 2 + (a.category === article.category ? 1 : 0) }))
    .sort((x, y) => y.score - x.score || new Date(y.a.publishedAt) - new Date(x.a.publishedAt))
    .slice(0, 3)
    .map((x) => x.a);
  const outline = articleOutline(article);
  const cta = articleCta(article);
  const services = relatedServices(article);
  const url = urlFor(article.slug);
  const image = abs(article.image);
  const updated = article.updatedAt && article.publishedAt && new Date(article.updatedAt) - new Date(article.publishedAt) > 864e5;
  const faqs = Array.isArray(article.faqs) ? article.faqs : [];
  const references = Array.isArray(article.references) ? article.references : [];
  const otherEdition = (article.translations || [])[0];
  const words = article.wordCount || plainText(article.body || [article.intro, ...(article.sections || []).flatMap((s) => [...s.paragraphs, ...s.list])].join(' ')).split(/\s+/).length;

  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      headline: article.title,
      description: article.seoDescription || article.excerpt,
      image: [image],
      inLanguage: lang,
      datePublished: article.publishedAt,
      dateModified: article.updatedAt || article.publishedAt,
      author: { '@type': 'Organization', name: article.author || site.name, url: site.url },
      publisher: { '@type': 'Organization', name: site.name, logo: { '@type': 'ImageObject', url: `${site.url}${site.logo.src}` } },
      articleSection: article.categoryName,
      keywords: (article.keywords || []).join(', '),
      wordCount: words,
      ...(references.length && { citation: references.map((r) => r.url) }),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: t.home, item: site.url },
        { '@type': 'ListItem', position: 2, name: t.insights, item: `${site.url}/blog` },
        { '@type': 'ListItem', position: 3, name: article.title, item: url },
      ],
    },
    ...(faqs.length
      ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) }]
      : []),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />

      <main className="min-h-screen bg-background px-4 pb-20 pt-28 sm:pt-32" lang={lang} dir={dir}>
        <div className="mx-auto max-w-6xl">
          <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Link href="/" className="transition-colors hover:text-primary">{t.home}</Link>
            <span aria-hidden="true">/</span>
            <Link href="/blog" className="transition-colors hover:text-primary">{t.insights}</Link>
            <span aria-hidden="true">/</span>
            {article.category ? <Link href={`/blog?category=${article.category}`} className="transition-colors hover:text-primary">{article.categoryName}</Link> : <span>{article.categoryName}</span>}
          </nav>

          <header className="mx-auto mb-10 max-w-3xl text-center lg:mx-0 lg:max-w-4xl lg:text-start">
            <p className="mb-4 text-xs font-medium uppercase tracking-[0.22em] text-primary">{article.categoryName}</p>
            <h1 className="mb-6 text-balance text-3xl font-bold leading-[1.12] tracking-tight text-foreground sm:text-5xl md:text-[3.4rem]">{article.title}</h1>
            {article.excerpt && <p className="mb-7 text-lg leading-relaxed text-muted-foreground sm:text-xl">{article.excerpt}</p>}
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm text-muted-foreground lg:justify-start">
              <span className="text-foreground">{t.by} {article.author || 'EMS Editorial Team'}</span>
              <span aria-hidden="true">·</span>
              <span>{t.published} <time dateTime={article.publishedAt}>{date(article.publishedAt, lang)}</time></span>
              {updated && (<><span aria-hidden="true">·</span><span>{t.updated} <time dateTime={article.updatedAt}>{date(article.updatedAt, lang)}</time></span></>)}
              <span aria-hidden="true">·</span>
              <span>{article.readingTime} {t.min}</span>
              {otherEdition && (<><span aria-hidden="true">·</span><Link href={`/blog/${encodeURIComponent(otherEdition.slug)}`} hrefLang={otherEdition.language} className="text-primary hover:underline">{t.readIn}</Link></>)}
            </div>
          </header>

          {article.image && (
            <div className="relative mb-12 aspect-[40/21] overflow-hidden rounded-2xl border border-white/10 sm:rounded-3xl">
              <Image src={article.image} alt={article.imageAlt || article.title} fill sizes="(max-width: 1200px) 100vw, 1152px" className="object-cover" priority unoptimized={!canOptimise(article.image)} />
            </div>
          )}

          <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-16">
            <article className="min-w-0 max-w-3xl">
              {outline.length > 2 && (
                <details className="mb-10 rounded-2xl border border-white/10 bg-white/[0.02] p-5 lg:hidden">
                  <summary className="cursor-pointer text-sm font-medium text-foreground">{t.toc}</summary>
                  <ol className="mt-4 space-y-2 text-sm">{outline.filter((o) => o.level === 2).map((o) => <li key={o.id}><a href={`#${o.id}`} className="text-muted-foreground hover:text-primary">{o.text}</a></li>)}</ol>
                </details>
              )}

              <ArticleBody article={article} links={links} />

              {faqs.length > 0 && (
                <section className="mt-16" aria-labelledby="faq-heading">
                  <h2 id="faq-heading" className="mb-6 scroll-mt-28 text-2xl font-semibold text-foreground sm:text-[1.9rem]">{t.faq}</h2>
                  <div className="divide-y divide-white/10 rounded-2xl border border-white/10">
                    {faqs.map((f, i) => (
                      <details key={i} className="group px-5 py-4 open:bg-white/[0.02]" {...(i === 0 && { open: true })}>
                        <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-base font-medium text-foreground">
                          {f.question}
                          <span className="mt-1 text-primary transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                        </summary>
                        <p className="mt-3 leading-relaxed text-muted-foreground">{f.answer}</p>
                      </details>
                    ))}
                  </div>
                </section>
              )}

              <aside className="relative mt-16 overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/[0.12] via-white/[0.02] to-transparent p-7 sm:p-10">
                <p className="mb-3 text-2xl font-semibold leading-snug text-foreground sm:text-3xl">{cta.title}</p>
                <p className="mb-7 max-w-xl leading-relaxed text-muted-foreground">{cta.text}</p>
                <div className="flex flex-wrap gap-3">
                  <Link href={cta.href} className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">{cta.button}<ArrowUpRight size={16} /></Link>
                  <Link href="/#contact" className="inline-flex items-center rounded-full border border-white/15 px-6 py-3 text-sm font-medium text-foreground transition-colors hover:border-primary/60">{t.talk}</Link>
                </div>
              </aside>

              {references.length > 0 && (
                <section className="mt-14" aria-labelledby="refs-heading">
                  <h2 id="refs-heading" className="mb-4 text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground">{t.refs}</h2>
                  <ol className="list-decimal space-y-2 ps-5 text-sm text-muted-foreground marker:text-primary/70">
                    {references.map((r, i) => (
                      <li key={i}>
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-foreground/90 underline decoration-white/20 underline-offset-4 hover:text-primary">{r.title}</a>
                        {r.publisher && <span> — {r.publisher}</span>}
                        {r.publishedAt && <span>, {date(r.publishedAt, lang)}</span>}
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              <div className="mt-12 flex flex-col gap-6 border-t border-white/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
                {article.tags?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">{article.tags.map((tag) => <Link key={tag} href={`/blog?q=${encodeURIComponent(tag)}`} className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground">{tag}</Link>)}</div>
                ) : <span />}
                <ShareButtons url={url} title={article.title} label={t.share} />
              </div>
            </article>

            <aside className="hidden lg:block">
              <div className="sticky top-28 space-y-10">
                <TableOfContents items={outline} title={t.toc} />
                {services.length > 0 && (
                  <div>
                    <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-primary">{t.services}</p>
                    <ul className="space-y-3">
                      {services.map((s) => (
                        <li key={s.slug}>
                          <Link href={`/services/${s.slug}`} className="group block rounded-2xl border border-white/10 p-4 transition-colors hover:border-primary/40">
                            <p className="flex items-center justify-between text-sm font-semibold text-foreground">{s.title}<ArrowUpRight size={15} className="text-muted-foreground transition-colors group-hover:text-primary" /></p>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{s.summary}</p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>

        {related.length > 0 && (
          <section className="mx-auto mt-24 max-w-6xl" aria-labelledby="related-heading">
            <h2 id="related-heading" className="mb-8 text-2xl font-semibold text-foreground">{t.related}</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((a) => <ArticleCard key={a.slug} article={a} />)}</div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
