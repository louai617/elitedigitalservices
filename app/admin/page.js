import AdminDashboard from '@/components/blog/AdminDashboard';
import { getAllArticles, isStorageWritable } from '@/lib/blog/store';
import { isAIConfigured, getAIConfig } from '@/lib/blog/ai-provider';
import { CATEGORIES } from '@/lib/blog/schema';
import { usesCrm } from '@/lib/blog/source';

export const dynamic = 'force-dynamic';
// Never let the admin surface be indexed, even if the auth layer is misconfigured.
export const metadata = { title: 'Content Admin', robots: { index: false, follow: false } };

export default async function AdminPage() {
  if (usesCrm()) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center">
          <h1 className="mb-3 text-2xl font-bold text-foreground">Insights have moved</h1>
          <p className="mb-6 text-muted-foreground">Articles are now researched, written, reviewed and published by the SEO engine in the team workspace.</p>
          <a href="https://team.elitemedia.qa/seo" className="inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Open SEO &amp; Insights</a>
        </div>
      </main>
    );
  }
  const articles = await getAllArticles({ fresh: true });

  const aiConfig = {
    configured: isAIConfigured(),
    // Surfaced here because a read-only host silently breaks generation, and
    // the dashboard is where that needs to be visible before it is relied on.
    storageWritable: await isStorageWritable(),
  };

  if (aiConfig.configured) {
    const cfg = getAIConfig();
    Object.assign(aiConfig, {
      provider: cfg.provider,
      model: cfg.model,
      articlesPerDay: Number(process.env.BLOG_ARTICLES_PER_DAY || 1),
      maxWords: Number(process.env.BLOG_MAX_WORDS || 1100),
      cronConfigured: Boolean(process.env.CRON_SECRET),
    });
  }

  return <AdminDashboard initialArticles={articles} aiConfig={aiConfig} categories={CATEGORIES} />;
}
