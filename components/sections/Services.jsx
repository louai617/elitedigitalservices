"use client";

import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { site } from "@/lib/site-config";
import { serviceIcon } from "./service-icons";
import { Reveal, SectionHeading } from "./section-heading";

/** Sets the cursor position on the card so the .spotlight glow follows it. */
function trackPointer(e) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
}

function ServiceCard({ service, index }) {
  const Icon = serviceIcon(service.slug);
  return (
    <Reveal delay={(index % 3) * 0.08} className="h-full">
      <Link
        href={`/services/${service.slug}`}
        onMouseMove={trackPointer}
        className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-white/[0.01] transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_20px_60px_-20px_rgba(234,184,119,0.25)] p-6 sm:p-8"
      >
        <div className="spotlight pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden />

        <div className="relative flex items-start justify-between">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary transition-transform duration-300 group-hover:scale-110">
            <Icon className="h-[22px] w-[22px]" aria-hidden />
          </span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-white/40 transition-all duration-300 group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </span>
        </div>

        <h3 className="relative mt-6 text-xl font-semibold tracking-tight text-white">{service.title}</h3>
        <p className="relative mt-2 text-[15px] leading-relaxed text-white/55">{service.summary}</p>

        <ul className="relative mt-6 hidden space-y-2.5 border-t border-white/[0.06] pt-5 sm:block">
          {service.offerings.slice(0, 3).map((o) => (
            <li key={o} className="flex items-start gap-2.5 text-sm text-white/70">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              {o}
            </li>
          ))}
        </ul>
      </Link>
    </Reveal>
  );
}

export default function ServicesSection() {
  return (
    <section aria-labelledby="services-heading" className="relative bg-[#02040a] py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          id="services-heading"
          eyebrow="What we do"
          title="Our Digital Expertise"
          intro="Everything your brand needs to get found, look the part and turn attention into customers — from the first post to the last line of code, under one roof."
        />

        <div className="mt-16 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {site.services.map((service, i) => (
            <ServiceCard key={service.slug} service={service} index={i} />
          ))}
        </div>

        <Reveal className="mt-12 text-center">
          <p className="text-white/50">
            Not sure what you need?{" "}
            <Link href="#contact" className="font-medium text-primary underline-offset-4 hover:underline">
              Tell us about your goals
            </Link>{" "}
            and we&apos;ll recommend the right mix.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
