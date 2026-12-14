"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Instagram, Menu, X } from "lucide-react";
import Logo from "./Logo";
import { site } from "@/lib/site-config";

const LINKS = [
  { href: "/#services", label: "Services" },
  { href: "/#projects", label: "Work" },
  { href: "/#approach", label: "Approach" },
  { href: "/blog", label: "Insights" },
];

/**
 * Site-wide top bar. Transparent over the home hero, frosted once the page
 * scrolls. Project pages and the admin have their own bars, so it stays out
 * of those.
 */
export default function SiteHeader() {
  const pathname = usePathname() || "/";
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const home = pathname === "/";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the mobile menu on navigation and lock page scroll while it is open.
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  if (pathname.startsWith("/projects/") || pathname.startsWith("/admin")) return null;

  const solid = scrolled || !home || open;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color] duration-300 ${
        solid ? "border-b border-white/[0.06] bg-[#02040a]/80 backdrop-blur-xl" : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:h-[72px] sm:px-6">
        <Link href="/" aria-label={`${site.name} — home`} className="transition-opacity hover:opacity-90">
          <Logo markClassName="h-8 w-8 sm:h-9 sm:w-9" />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-full px-4 py-2 text-sm transition-colors hover:text-white ${
                l.href === "/blog" && pathname.startsWith("/blog") ? "text-primary" : "text-white/65"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/#contact"
            className="group hidden items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_0_24px_-6px_rgba(234,184,119,0.6)] transition hover:brightness-110 sm:inline-flex"
          >
            Start a project
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white md:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="h-[calc(100dvh-4rem)] overflow-y-auto border-t border-white/[0.06] bg-[#02040a] px-4 pb-10 pt-6 md:hidden"
          >
            <nav className="flex flex-col" aria-label="Mobile">
              {LINKS.map((l, i) => (
                <motion.div
                  key={l.href}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.04 * i }}
                >
                  <Link
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between border-b border-white/[0.06] py-4 text-2xl font-medium text-white"
                  >
                    {l.label}
                    <ArrowRight className="h-5 w-5 text-white/30" aria-hidden />
                  </Link>
                </motion.div>
              ))}
            </nav>
            <Link
              href="/#contact"
              onClick={() => setOpen(false)}
              className="mt-8 flex items-center justify-center gap-2 rounded-full bg-primary py-4 text-base font-semibold text-primary-foreground"
            >
              Start a project <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <div className="mt-8 flex items-center justify-between text-sm text-white/50">
              <a href={`mailto:${site.contact.email}`} className="hover:text-white">{site.contact.email}</a>
              <a href={site.social.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="hover:text-white">
                <Instagram className="h-5 w-5" />
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
