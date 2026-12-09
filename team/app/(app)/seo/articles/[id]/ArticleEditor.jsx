"use client";

import { startTransition, useActionState, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { saveArticle } from "../../actions";

const counter = (v, min, max) => {
  const n = (v || "").length;
  return <span className={`text-[11px] ${n < min || n > max ? "text-gold" : "text-mute"}`}>{n}/{max}</span>;
};

export default function ArticleEditor({ article, categories, live }) {
  const [state, action, pending] = useActionState(saveArticle, null);
  const [faqs, setFaqs] = useState(article.faqs || []);
  const [seoTitle, setSeoTitle] = useState(article.seoTitle);
  const [meta, setMeta] = useState(article.metaDescription);
  const dir = article.language === "ar" ? "rtl" : "ltr";
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); fd.set("faqs", JSON.stringify(faqs)); startTransition(() => action(fd)); }}
      className="space-y-5"
    >
      <input type="hidden" name="id" value={article.id} />
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block md:col-span-2"><span className="mb-1.5 block text-xs text-mute">Headline (H1)</span><input name="title" defaultValue={article.title} dir={dir} className="input text-base font-semibold" /></label>
        <label className="block"><span className="mb-1.5 flex justify-between text-xs text-mute">SEO title {counter(seoTitle, 30, 60)}</span><input name="seoTitle" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} dir={dir} className="input" /></label>
        <label className="block"><span className="mb-1.5 block text-xs text-mute">URL</span>
          <div className="flex items-center rounded-[0.6rem] border border-line bg-ink pl-3 text-sm text-mute"><span>/blog/</span><input name="slug" defaultValue={article.slug} readOnly={live} className="w-full bg-transparent px-1 py-2.5 text-bone outline-none read-only:text-mute" /></div>
          {live && <span className="mt-1 block text-[11px] text-mute">Locked while live, so links and rankings are kept.</span>}
        </label>
        <label className="block md:col-span-2"><span className="mb-1.5 flex justify-between text-xs text-mute">Meta description {counter(meta, 120, 160)}</span><textarea name="metaDescription" rows={2} value={meta} onChange={(e) => setMeta(e.target.value)} dir={dir} className="input" /></label>
        <label className="block md:col-span-2"><span className="mb-1.5 block text-xs text-mute">Excerpt (cards)</span><textarea name="excerpt" rows={2} defaultValue={article.excerpt} dir={dir} className="input" /></label>
        <label className="block"><span className="mb-1.5 block text-xs text-mute">Primary keyword</span><input name="primaryKeyword" defaultValue={article.primaryKeyword} dir={dir} className="input" /></label>
        <label className="block"><span className="mb-1.5 block text-xs text-mute">Category</span>
          <select name="categoryId" defaultValue={article.categoryId || ""} className="input"><option value="">—</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="block"><span className="mb-1.5 block text-xs text-mute">Secondary keywords (comma separated)</span><input name="secondaryKeywords" defaultValue={article.secondaryKeywords.join(", ")} dir={dir} className="input" /></label>
        <label className="block"><span className="mb-1.5 block text-xs text-mute">Tags (comma separated)</span><input name="tags" defaultValue={article.tags.join(", ")} dir={dir} className="input" /></label>
      </div>

      <label className="block">
        <span className="mb-1.5 flex justify-between text-xs text-mute"><span>Article (Markdown: <code>## Heading</code>, <code>### Sub-heading</code>, <code>- list</code>, <code>[text](url)</code>, <code>**bold**</code>)</span></span>
        <textarea name="body" defaultValue={article.body} rows={28} dir={dir} className="input font-mono text-[13px] leading-relaxed" />
      </label>

      <div>
        <div className="mb-2 flex items-center justify-between"><span className="text-xs text-mute">FAQs</span><button type="button" onClick={() => setFaqs([...faqs, { question: "", answer: "" }])} className="inline-flex items-center gap-1 text-xs text-gold"><Plus size={13} />Add</button></div>
        <div className="space-y-2">
          {faqs.map((f, i) => (
            <div key={i} className="flex gap-2 rounded-xl border border-line p-3">
              <div className="flex-1 space-y-2">
                <input value={f.question} onChange={(e) => setFaqs(faqs.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)))} placeholder="Question" dir={dir} className="input py-1.5 text-sm" />
                <textarea value={f.answer} onChange={(e) => setFaqs(faqs.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))} rows={2} placeholder="Answer" dir={dir} className="input py-1.5 text-sm" />
              </div>
              <button type="button" onClick={() => setFaqs(faqs.filter((_, j) => j !== i))} className="self-start p-1 text-mute hover:text-red-300" aria-label="Remove FAQ"><X size={15} /></button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block md:col-span-2"><span className="mb-1.5 block text-xs text-mute">Cover image alt text</span><input name="imageAlt" defaultValue={article.imageAlt || ""} dir={dir} className="input" /></label>
        <label className="block"><span className="mb-1.5 block text-xs text-mute">Social share title</span><input name="ogTitle" defaultValue={article.ogTitle || ""} dir={dir} className="input" /></label>
        <label className="block"><span className="mb-1.5 block text-xs text-mute">Social share description</span><input name="ogDescription" defaultValue={article.ogDescription || ""} dir={dir} className="input" /></label>
        <label className="block"><span className="mb-1.5 block text-xs text-mute">Author line</span><input name="author" defaultValue={article.author} className="input" /></label>
      </div>

      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-3 border-t border-line bg-ink/90 px-1 py-3 backdrop-blur">
        <button disabled={pending} className="btn btn-primary">{pending && <Loader2 size={15} className="animate-spin" />}Save & re-check</button>
        {state?.error && <span className="text-sm text-red-300">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-300">{state.ok}</span>}
      </div>
    </form>
  );
}
