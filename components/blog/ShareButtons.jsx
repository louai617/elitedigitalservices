'use client';

import { useState } from 'react';
import { Check, Link2 } from 'lucide-react';

/** Share links (no third-party scripts or trackers) and copy-link. */
export default function ShareButtons({ url, title, label = 'Share' }) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const targets = [
    ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${u}`, 'in'],
    ['X', `https://twitter.com/intent/tweet?url=${u}&text=${t}`, '𝕏'],
    ['WhatsApp', `https://wa.me/?text=${t}%20${u}`, 'wa'],
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`, 'f'],
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="me-1 text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
      {targets.map(([name, href, mark]) => (
        <a key={name} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${name}`} className="flex h-9 min-w-9 items-center justify-center rounded-full border border-white/10 px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary">
          {mark}
        </a>
      ))}
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          } catch {}
        }}
        aria-label="Copy link"
        className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
      >
        {copied ? <Check size={15} /> : <Link2 size={15} />}
      </button>
    </div>
  );
}
