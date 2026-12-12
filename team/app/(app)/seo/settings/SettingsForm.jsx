"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/client-ui";
import { saveSeoSettings, testGeminiAction } from "../actions";
import { DEFAULT_CALENDAR, DEFAULT_INDUSTRIES } from "@/lib/seo/playbook";

const FACTORS = [["demand", "Search demand"], ["relevance", "Relevance to EMS services"], ["intent", "Search intent & business potential"], ["momentum", "Trend momentum"], ["competition", "Competition / ranking opportunity"], ["freshness", "Content freshness"]];
const L = ({ label, hint, children, className = "" }) => (
  <label className={`block ${className}`}><span className="mb-1.5 block text-xs font-medium text-mute">{label}</span>{children}{hint && <span className="mt-1 block text-[11px] text-mute/70">{hint}</span>}</label>
);

export function SettingsForm({ s, categories }) {
  const [state, action] = useActionState(saveSeoSettings, null);
  const total = Object.values(s.weights).reduce((a, b) => a + b, 0);
  return (
    <form action={action} className="space-y-6">
      <section id="publishing" className="card grid gap-4 p-5 md:grid-cols-3">
        <h2 className="text-sm font-semibold md:col-span-3">Publishing</h2>
        <L label="Mode" hint="Automatic publishes articles that pass both quality bars; anything below them waits for review." className="md:col-span-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {[["automatic", "Automatic", "Publish qualifying articles daily"], ["approval", "Approval", "Generate daily, you approve"], ["manual", "Manual", "Only when you ask"]].map(([v, t, d]) => (
              <label key={v} className="flex cursor-pointer gap-3 rounded-xl border border-line p-3 has-[:checked]:border-gold/60 has-[:checked]:bg-gold/5">
                <input type="radio" name="mode" value={v} defaultChecked={s.mode === v} className="mt-1 accent-[#EAB877]" />
                <span><span className="block text-sm font-semibold">{t}</span><span className="text-xs text-mute">{d}</span></span>
              </label>
            ))}
          </div>
        </L>
        <L label="Articles per day" hint="0 pauses generation."><input type="number" name="dailyLimit" min="0" max="5" defaultValue={s.dailyLimit} className="input" /></L>
        <L label="Daily run time"><input type="time" name="publishTime" defaultValue={s.publishTime} className="input" /></L>
        <L label="Timezone"><input name="timezone" defaultValue={s.timezone} className="input" /></L>
        <L label="Languages">
          <div className="flex gap-4 pt-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="lang_en" defaultChecked={s.languages.en} className="accent-[#EAB877]" />English</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="lang_ar" defaultChecked={s.languages.ar} className="accent-[#EAB877]" />العربية</label>
          </div>
        </L>
        <L label="Arabic editions" hint="Localised (not literal) Arabic version of each new English article. Published only if it clears the quality bars."><label className="flex items-center gap-2 pt-2 text-sm"><input type="checkbox" name="autoTranslate" defaultChecked={s.autoTranslate} className="accent-[#EAB877]" />Write automatically</label></L>
        <L label="Target countries" hint="ISO codes, comma separated"><input name="countries" defaultValue={s.countries.join(", ")} className="input" /></L>
        <L label="Main country (search data)"><input name="primaryCountry" defaultValue={s.primaryCountry} maxLength={2} className="input uppercase" /></L>
        <L label="Article length (words)"><div className="flex items-center gap-2"><input type="number" name="wordsMin" defaultValue={s.wordsMin} className="input" /><span className="text-mute">–</span><input type="number" name="wordsMax" defaultValue={s.wordsMax} className="input" /></div></L>
        <L label="Categories to write about" hint="None ticked = all enabled categories" className="md:col-span-3">
          <div className="flex flex-wrap gap-2">{categories.map((c) => <label key={c.slug} className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-gold/60"><input type="checkbox" name="categories" value={c.slug} defaultChecked={s.categories.includes(c.slug)} className="accent-[#EAB877]" />{c.name}</label>)}</div>
        </L>
      </section>

      <section id="quality" className="card grid gap-4 p-5 md:grid-cols-4">
        <h2 className="text-sm font-semibold md:col-span-4">Quality bars</h2>
        <L label="Minimum SEO score"><input type="number" name="minSeoScore" min="0" max="100" defaultValue={s.minSeoScore} className="input" /></L>
        <L label="Minimum quality score"><input type="number" name="minQualityScore" min="0" max="100" defaultValue={s.minQualityScore} className="input" /></L>
        <L label="Minimum topic score" hint="Days with no topic above this produce nothing."><input type="number" name="minTopicScore" min="0" max="100" defaultValue={s.minTopicScore} className="input" /></L>
        <L label="Topics to collect per day"><input type="number" name="topicsPerDay" min="10" max="50" defaultValue={s.topicsPerDay} className="input" /></L>
      </section>

      <section id="topics" className="card grid gap-4 p-5 md:grid-cols-2">
        <h2 className="text-sm font-semibold md:col-span-2">Topic strategy</h2>
        <L label="Search-led share of topics (%)" hint="Cost guides, comparisons, industry playbooks, problems and seasonal pieces — what people in Qatar actually search. The rest comes from news and trends." className="md:col-span-2">
          <input type="number" name="searchLedShare" min="0" max="100" defaultValue={s.searchLedShare ?? 70} className="input max-w-32" />
        </L>
        <L label="Industries to target" hint="One per line. Used for industry playbooks (e.g. “website for clinics in Qatar”).">
          <textarea name="industries" rows={8} defaultValue={(s.industries?.length ? s.industries : DEFAULT_INDUSTRIES).join("\n")} className="input text-sm" />
        </L>
        <L label="Seasonal calendar" hint="One per line: MM-DD | Event (yearly) or YYYY-MM-DD | Event | note. Topics are planned ~10 weeks ahead.">
          <textarea name="calendar" rows={8} defaultValue={s.calendar || DEFAULT_CALENDAR} className="input font-mono text-xs" />
        </L>
        <L label="EMS facts (prices, packages, timelines, process)" hint="Trusted facts the writer may quote — e.g. “Business websites from QAR 6,000, delivered in 3–5 weeks”. Without them, cost guides explain price drivers without inventing numbers." className="md:col-span-2">
          <textarea name="companyFacts" rows={5} defaultValue={s.companyFacts || ""} placeholder="Business website: from QAR … · E-commerce store: from QAR … · AI WhatsApp chatbot: from QAR … · Typical timeline: …" className="input text-sm" />
        </L>
      </section>

      <section id="weights" className="card p-5">
        <h2 className="mb-1 text-sm font-semibold">Topic scoring weights</h2>
        <p className="mb-4 text-xs text-mute">Relative importance (currently totals {total}). A factor without real data for a topic is left out rather than guessed.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{FACTORS.map(([k, label]) => <L key={k} label={label}><input type="number" name={`w_${k}`} min="0" max="100" defaultValue={s.weights[k]} className="input" /></L>)}</div>
      </section>

      <section id="gemini-prefs" className="card grid gap-4 p-5 md:grid-cols-3">
        <h2 className="text-sm font-semibold md:col-span-3">Gemini usage</h2>
        <L label="Model"><input name="model" defaultValue={s.gemini.model} className="input" /></L>
        <L label="Fallback model" hint="Used when the main model's daily quota runs out."><input name="fallbackModel" defaultValue={s.gemini.fallbackModel} className="input" /></L>
        <L label="Research with Google Search grounding" hint="Real, cited web sources for each article. Uses grounding quota."><label className="flex items-center gap-2 pt-2 text-sm"><input type="checkbox" name="grounding" defaultChecked={s.gemini.grounding} className="accent-[#EAB877]" />On</label></L>
        <L label="Minimum gap between requests (ms)" hint="7000 ≈ 8/minute — under the free-tier limit."><input type="number" name="minIntervalMs" defaultValue={s.gemini.minIntervalMs} className="input" /></L>
        <L label="Daily request budget"><input type="number" name="dailyRequestLimit" defaultValue={s.gemini.dailyRequestLimit} className="input" /></L>
      </section>

      <section id="refresh" className="card grid gap-4 p-5 md:grid-cols-3">
        <h2 className="text-sm font-semibold md:col-span-3">Content refresh</h2>
        <L label="Weekly scan"><label className="flex items-center gap-2 pt-2 text-sm"><input type="checkbox" name="refreshEnabled" defaultChecked={s.refresh.enabled} className="accent-[#EAB877]" />Every Monday</label></L>
        <L label="Flag as outdated after (months)"><input type="number" name="staleMonths" defaultValue={s.refresh.staleMonths} className="input" /></L>
      </section>

      <div className="sticky bottom-0 flex items-center gap-3 border-t border-line bg-ink/90 py-3 backdrop-blur">
        <SubmitButton>Save settings</SubmitButton>
        {state?.error && <span className="text-sm text-red-300">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-300">{state.ok}</span>}
      </div>
    </form>
  );
}

export function GeminiTest() {
  const [state, action] = useActionState(testGeminiAction, null);
  return (
    <form action={action} className="flex items-center gap-3">
      <SubmitButton className="btn btn-ghost btn-sm" pendingText="Testing…">Test connection</SubmitButton>
      {state?.error && <span className="text-xs text-red-300">{state.error}</span>}
      {state?.ok && <span className="text-xs text-emerald-300">{state.ok}</span>}
    </form>
  );
}
