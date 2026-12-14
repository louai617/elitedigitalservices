import Link from "next/link";
import { ArrowRight, Instagram, Mail, MapPin } from "lucide-react";
import Logo from "@/components/brand/Logo";
import { site } from "@/lib/site-config";

const COMPANY = [
  { href: "/#projects", label: "Our work" },
  { href: "/#approach", label: "Approach" },
  { href: "/blog", label: "Insights" },
  { href: "/#contact", label: "Contact" },
  { href: "/privacy", label: "Privacy policy" },
];

export default function Footer({ cta = true }) {
  const year = new Date().getFullYear();

  return (
    <footer className="relative border-t border-white/[0.06] bg-[#02040a] text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Closing call to action — off on the home page, which ends on the contact form. */}
        {cta && (
        <div className="flex flex-col items-start justify-between gap-6 border-b border-white/[0.06] py-14 sm:flex-row sm:items-center">
          <div>
            <p className="text-2xl font-semibold tracking-tight sm:text-3xl">Have a project in mind?</p>
            <p className="mt-2 text-white/50">Let&apos;s talk about what you want to build next.</p>
          </div>
          <Link
            href="/#contact"
            className="group inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-[15px] font-semibold text-primary-foreground transition hover:brightness-110"
          >
            Start a project
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
        </div>
        )}

        <div className="grid gap-12 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_0.8fr_1fr]">
          <div>
            <Logo markClassName="h-10 w-10" />
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/50">{site.description}</p>
            <a
              href={site.social.instagram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="mt-6 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-white/60 transition hover:border-primary/50 hover:text-primary"
            >
              <Instagram className="h-[18px] w-[18px]" />
            </a>
          </div>

          <nav aria-label="Services">
            <p className="text-sm font-semibold text-white">Services</p>
            <ul className="mt-5 space-y-3 text-sm">
              {site.services.map((s) => (
                <li key={s.slug}>
                  <Link href={`/services/${s.slug}`} className="text-white/50 transition-colors hover:text-white">
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Company">
            <p className="text-sm font-semibold text-white">Company</p>
            <ul className="mt-5 space-y-3 text-sm">
              {COMPANY.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-white/50 transition-colors hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <p className="text-sm font-semibold text-white">Get in touch</p>
            <ul className="mt-5 space-y-4 text-sm">
              <li>
                <a href={`mailto:${site.contact.email}`} className="flex items-center gap-3 text-white/50 transition-colors hover:text-white">
                  <Mail className="h-4 w-4 text-primary" aria-hidden />
                  {site.contact.email}
                </a>
              </li>
              {site.contact.locations.map((loc) => (
                <li key={loc} className="flex items-center gap-3 text-white/50">
                  <MapPin className="h-4 w-4 text-primary" aria-hidden />
                  {loc}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-white/[0.06] py-6 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {site.name} ({site.shortName}). All rights reserved.</p>
          <p>Made in Doha, Qatar</p>
        </div>
      </div>
    </footer>
  );
}
