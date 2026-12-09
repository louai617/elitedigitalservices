"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/seo", "Overview"],
  ["/seo/topics", "Topics"],
  ["/seo/articles", "Articles"],
  ["/seo/analytics", "Search analytics"],
  ["/seo/refresh", "Refresh"],
  ["/seo/jobs", "Automation log"],
  ["/seo/settings", "Settings"],
];

export default function SeoNav({ counts = {} }) {
  const path = usePathname();
  return (
    <nav className="scroll-thin -mx-4 mb-8 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0" aria-label="SEO sections">
      {TABS.map(([href, label]) => {
        const active = href === "/seo" ? path === "/seo" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm transition ${active ? "border-gold font-semibold text-gold" : "border-transparent text-mute hover:text-bone"}`}>
            {label}
            {counts[href] > 0 && <span className="rounded-full bg-gold px-1.5 text-[11px] font-bold text-ink">{counts[href]}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
