import Link from 'next/link';
import { ArrowUpRight, Rss, Search } from 'lucide-react';
import { getInsights } from '@/lib/blog/source';
import { site } from '@/lib/site-config';
import ArticleCard from '@/components/blog/ArticleCard';
import Footer from '@/components/sections/footer';

export const revalidate = 300;
const PAGE_SIZE = 9;

export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  const { categories } = await getInsights();
  const cat = categories.find((c) => c.slug === sp.category);
  const page = Math.max(1, Number(sp.page) || 1);
  const title = cat ? `${cat.name} — Insights` : 'Insights — AI, Web, Marketing & Digital Transformation in Qatar';
  const canonical = `/blog${cat ? `?category=${cat.slug}` : ''}${page > 1 ? `${cat ? '&' : '?'}page=${page}` : ''}`;
  return {
    title,
    description: cat
      ? `Articles on ${cat.name.toLowerCase()} for businesses in Qatar and the GCC, from ${site.fullName}.`
      : `Practical articles on AI and automation, web development, digital marketing, SEO and digital transformation for businesses in Qatar and the GCC, from ${site.fullName}.`,
    alternates: { canonical, types: { 'application/rss+xml': `${site.url}/blog/rss.xml` } },
    // Search results are for visitors, not for the index.
    ...(sp.q && { robots: { index: false, follow: true } }),
    openGraph: { type: 'website', url: `${site.url}${canonical}`, title: `${title} | ${site.shortName}`, images: [{ url: site.ogImage, width: 1200, height: 630, alt: site.logo.alt }] },
  };
}

const match = (a, q) => {
  const s = q.toLowerCase();
  return [a.title, a.excerpt, ...(a.keywords || []), ...(a.tags || [])].some((x) => String(x || '').toLowerCase().includes(s));
};

export default async function BlogPage({ searchParams }) {
  const sp = await searchParams;
  const { articles: everything, categories, trending: trendingSlugs } = await getInsights();
  const languages = [...new Set(everything.map((a) => a.language))];
  const lang = sp.lang === 'ar' && languages.includes('ar') ? 'ar' : 'en';
  const all = everything.filter((a) => a.language === lang);
  const q = String(sp.q || '').trim().slice(0, 80);
  const category = categories.find((c) => c.slug === sp.category)?.slug || null;
  const filtered = all.filter((a) => (!category || a.category === category) && (!q || match(a, q)));
  const browsing = !!(category || q);
  const featured = !browsing ? all[0] : null;
  const pool = featured ? filtered.slice(1) : filtered;
  const pages = Math.max(1, Math.ceil(pool.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), pages);
  const shown = pool.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const trending = trendingSlugs.map((s) => all.find((a) => a.slug === s)).filter((a) => a && a.slug !== featured?.slug).slice(0, 4);
  const presentCats = categories.filter((c) => all.some((a) => a.category === c.slug));
  const tagCounts = new Map();
  for (const a of all) for (const tag of a.tags || []) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  const topics = [...tagCounts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t]) => t);
  const href = (extra) => {
    const p = new URLSearchParams(Object.entries({ lang: lang === 'ar' ? 'ar' : undefined, category, q: q || undefined, ...extra }).filter(([, v]) => v != null && v !== ''));
    return `/blog${p.size ? `?${p}` : ''}`;
  };

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: site.url },
      { '@type': 'ListItem', position: 2, name: 'Insights', item: `${site.url}/blog` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />
      <main className="min-h-screen bg-background px-4 pb-20 pt-28 sm:pt-32" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
        <div className="mx-auto max-w-7xl">
          <header className="mb-10 grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-end">
            <div>
              <p className="mb-4 text-xs font-medium uppercase tracking-[0.22em] text-primary">{site.shortName} Insights</p>
              <h1 className="mb-5 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground sm:text-6xl">
                {lang === 'ar' ? 'أفكار تدفع الأعمال إلى الأمام' : 'Ideas that move businesses forward'}
              </h1>
              <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
                {lang === 'ar'
                  ? 'مقالات عملية في الذكاء الاصطناعي وتطوير المواقع والتسويق الرقمي والتحول الرقمي — للشركات في قطر والخليج.'
                  : 'Practical writing on AI and automation, web development, digital marketing and digital transformation — for businesses in Qatar and across the GCC.'}
              </p>
            </div>
            <form action="/blog" className="relative" role="search">
              {lang === 'ar' && <input type="hidden" name="lang" value="ar" />}
              {category && <input type="hidden" name="category" value={category} />}
              <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input type="search" name="q" defaultValue={q} placeholder={lang === 'ar' ? 'ابحث في المقالات…' : 'Search articles…'} aria-label="Search articles" className="w-full rounded-full border border-white/10 bg-white/[0.03] py-3.5 pe-4 ps-11 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60" />
            </form>
          </header>

          <div className="mb-10 flex flex-wrap items-center gap-2 border-b border-white/10 pb-6" role="navigation" aria-label="Categories">
            <Link href={href({ category: undefined, page: undefined })} aria-current={!category ? 'page' : undefined} className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${!category ? 'border-primary bg-primary text-primary-foreground' : 'border-white/10 text-muted-foreground hover:border-primary/40 hover:text-foreground'}`}>{lang === 'ar' ? 'الكل' : 'All'}</Link>
            {presentCats.map((c) => (
              <Link key={c.slug} href={href({ category: c.slug, page: undefined })} aria-current={category === c.slug ? 'page' : undefined} className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${category === c.slug ? 'border-primary bg-primary text-primary-foreground' : 'border-white/10 text-muted-foreground hover:border-primary/40 hover:text-foreground'}`}>
                {lang === 'ar' ? c.nameAr || c.name : c.name}
              </Link>
            ))}
            <span className="ms-auto flex items-center gap-3">
              {languages.length > 1 && <Link href={lang === 'ar' ? '/blog' : '/blog?lang=ar'} className="text-xs text-muted-foreground hover:text-primary">{lang === 'ar' ? 'English' : 'العربية'}</Link>}
              <a href="/blog/rss.xml" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"><Rss size={13} />RSS</a>
            </span>
          </div>

          {all.length === 0 ? (
            <p className="rounded-2xl border border-white/10 bg-white/[0.02] p-12 text-center text-muted-foreground">The first articles are on their way. Check back shortly.</p>
          ) : (
            <>
              {featured && (
                <div className="mb-16 grid gap-10 lg:grid-cols-[1fr_320px]">
                  <section aria-labelledby="featured-heading">
                    <h2 id="featured-heading" className="sr-only">Featured article</h2>
                    <ArticleCard article={featured} featured priority />
                  </section>
                  <aside className="space-y-8">
                    {trending.length > 0 && (
                      <section aria-labelledby="trending-heading">
                        <h2 id="trending-heading" className="mb-4 text-xs font-medium uppercase tracking-[0.18em] text-primary">{lang === 'ar' ? 'الأكثر قراءة' : 'Trending on search'}</h2>
                        <ol className="space-y-5">{trending.map((a) => <li key={a.slug}><ArticleCard article={a} compact /></li>)}</ol>
                      </section>
                    )}
                    {topics.length > 0 && (
                      <section aria-labelledby="topics-heading">
                        <h2 id="topics-heading" className="mb-4 text-xs font-medium uppercase tracking-[0.18em] text-primary">{lang === 'ar' ? 'مواضيع' : 'Featured topics'}</h2>
                        <div className="flex flex-wrap gap-2">{topics.map((t) => <Link key={t} href={href({ q: t, page: undefined })} className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground">{t}</Link>)}</div>
                      </section>
                    )}
                    {!trending.length && !topics.length && all.slice(1, 4).length > 0 && (
                      <section>
                        <h2 className="mb-4 text-xs font-medium uppercase tracking-[0.18em] text-primary">{lang === 'ar' ? 'الأحدث' : 'Also new'}</h2>
                        <ol className="space-y-5">{all.slice(1, 4).map((a) => <li key={a.slug}><ArticleCard article={a} compact /></li>)}</ol>
                      </section>
                    )}
                  </aside>
                </div>
              )}

              {(browsing || pool.length > 0) && (
              <section aria-labelledby="latest-heading">
                <div className="mb-6 flex items-baseline justify-between gap-4">
                  <h2 id="latest-heading" className="text-2xl font-semibold text-foreground">
                    {q ? `${lang === 'ar' ? 'نتائج البحث عن' : 'Results for'} “${q}”` : category ? presentCats.find((c) => c.slug === category)?.[lang === 'ar' ? 'nameAr' : 'name'] || '' : lang === 'ar' ? 'أحدث المقالات' : 'Latest articles'}
                  </h2>
                  <span className="text-sm text-muted-foreground">{filtered.length} {lang === 'ar' ? 'مقال' : filtered.length === 1 ? 'article' : 'articles'}</span>
                </div>
                {shown.length === 0 ? (
                  <p className="rounded-2xl border border-white/10 bg-white/[0.02] p-10 text-center text-muted-foreground">{lang === 'ar' ? 'لا توجد مقالات مطابقة.' : 'No articles match that yet.'} <Link href={href({ q: undefined, category: undefined })} className="text-primary hover:underline">{lang === 'ar' ? 'عرض الكل' : 'See all articles'}</Link></p>
                ) : (
                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{shown.map((a) => <ArticleCard key={a.slug} article={a} />)}</div>
                )}
                {pages > 1 && (
                  <nav className="mt-12 flex items-center justify-center gap-2" aria-label="Pagination">
                    {page > 1 && <Link href={href({ page: page - 1 === 1 ? undefined : page - 1 })} rel="prev" className="rounded-full border border-white/10 px-4 py-2 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground">←</Link>}
                    {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                      <Link key={n} href={href({ page: n === 1 ? undefined : n })} aria-current={n === page ? 'page' : undefined} className={`flex h-10 w-10 items-center justify-center rounded-full border text-sm ${n === page ? 'border-primary bg-primary text-primary-foreground' : 'border-white/10 text-muted-foreground hover:border-primary/40'}`}>{n}</Link>
                    ))}
                    {page < pages && <Link href={href({ page: page + 1 })} rel="next" className="rounded-full border border-white/10 px-4 py-2 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground">→</Link>}
                  </nav>
                )}
              </section>
              )}

              <section className="mt-24 rounded-3xl border border-white/10 bg-white/[0.02] p-7 sm:p-10" aria-labelledby="services-heading">
                <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-primary">{lang === 'ar' ? 'من القراءة إلى التنفيذ' : 'From reading to doing'}</p>
                    <h2 id="services-heading" className="text-2xl font-semibold text-foreground sm:text-3xl">{lang === 'ar' ? 'كيف تساعدك EMS' : 'How EMS can help'}</h2>
                  </div>
                  <Link href="/#contact" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90">{lang === 'ar' ? 'تواصل معنا' : 'Talk to EMS'}<ArrowUpRight size={15} /></Link>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {site.services.map((s) => (
                    <Link key={s.slug} href={`/services/${s.slug}`} className="group rounded-2xl border border-white/10 p-5 transition-colors hover:border-primary/40">
                      <p className="flex items-center justify-between font-semibold text-foreground">{s.title}<ArrowUpRight size={16} className="text-muted-foreground transition-colors group-hover:text-primary" /></p>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.summary}</p>
                    </Link>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
