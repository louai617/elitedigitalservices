import Image from 'next/image';
import Link from 'next/link';
import { categoryTitle } from '@/lib/blog/schema';
import { canOptimise } from '@/lib/image-hosts';

function formatDate(value, lang) {
  if (!value) return '';
  return new Date(value).toLocaleDateString(lang === 'ar' ? 'ar-QA' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ArticleCard({ article, featured = false, priority = false, compact = false }) {
  const lang = article.language === 'ar' ? 'ar' : 'en';
  const category = article.categoryName || categoryTitle(article.category);
  if (compact) {
    return (
      <article className="group relative flex gap-4" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <Link href={`/blog/${encodeURIComponent(article.slug)}`} className="absolute inset-0 z-10"><span className="sr-only">{article.title}</span></Link>
        <div className="relative aspect-[40/21] w-28 shrink-0 overflow-hidden rounded-lg border border-white/10 sm:w-32">
          {article.image && <Image src={article.image} alt="" fill sizes="128px" className="object-cover" unoptimized={!canOptimise(article.image)} />}
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-primary">{category}</p>
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">{article.title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{article.readingTime} min</p>
        </div>
      </article>
    );
  }
  return (
    <article
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02] transition-colors hover:border-primary/40 ${featured ? 'md:grid md:grid-cols-[1.15fr_1fr]' : 'flex flex-col'}`}
    >
      <Link href={`/blog/${encodeURIComponent(article.slug)}`} className="absolute inset-0 z-10">
        <span className="sr-only">{article.title}</span>
      </Link>
      {/* Covers are 1200×630, so the frame matches that ratio. */}
      <div className="relative aspect-[40/21] overflow-hidden">
        {article.image ? (
          <Image
            src={article.image}
            alt={article.imageAlt || article.title}
            fill
            sizes={featured ? '(max-width: 768px) 100vw, 55vw' : '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'}
            className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            priority={priority}
            loading={priority ? undefined : 'lazy'}
            unoptimized={!canOptimise(article.image)}
          />
        ) : (
          <div className="h-full w-full bg-muted" />
        )}
      </div>
      <div className={`flex flex-1 flex-col gap-3 p-5 sm:p-6 ${featured ? 'md:justify-center md:p-10' : ''}`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="font-medium uppercase tracking-wider text-primary">{category}</span>
          <time dateTime={article.publishedAt}>{formatDate(article.publishedAt, lang)}</time>
          <span aria-hidden="true">·</span>
          <span>{article.readingTime} min{lang === 'ar' ? '' : ' read'}</span>
        </div>
        <h3 className={`text-balance font-semibold leading-snug text-foreground transition-colors group-hover:text-primary ${featured ? 'text-2xl md:text-[2.1rem] md:leading-tight' : 'text-lg'}`}>{article.title}</h3>
        <p className={`leading-relaxed text-muted-foreground ${featured ? 'text-base md:text-lg' : 'line-clamp-3 text-sm'}`}>{article.excerpt}</p>
        {featured && <span className="mt-2 text-sm font-medium text-primary">{lang === 'ar' ? 'اقرأ المقال ←' : 'Read the article →'}</span>}
      </div>
    </article>
  );
}
