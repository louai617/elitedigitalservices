'use client';

import { useEffect, useState } from 'react';

/** Sticky contents list that highlights the section being read. */
export default function TableOfContents({ items, title = 'On this page' }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean);
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-96px 0px -65% 0px' }
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [items]);
  if (items.length < 2) return null;
  return (
    <nav aria-label={title}>
      <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-primary">{title}</p>
      <ol className="space-y-1 border-s border-white/10">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              className={`-ms-px block border-s py-1.5 text-sm leading-snug transition-colors ${i.level === 3 ? 'ps-7' : 'ps-4'} ${active === i.id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              {i.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
