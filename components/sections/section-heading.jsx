"use client";

import { motion } from "framer-motion";

/** Fades and lifts its children into place the first time they scroll into view. */
export function Reveal({ children, delay = 0, y = 16, className = "", as = "div" }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </Tag>
  );
}

/** Eyebrow + title + intro, shared by every home-page section so they read as one system. */
export function SectionHeading({ eyebrow, title, intro, id, align = "center", className = "" }) {
  const centered = align === "center";
  return (
    <Reveal className={`${centered ? "mx-auto text-center" : ""} max-w-3xl ${className}`}>
      {eyebrow && (
        <p className={`mb-4 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.28em] text-primary`}>
          <span className="h-px w-6 bg-primary/60" aria-hidden />
          {eyebrow}
          {centered && <span className="h-px w-6 bg-primary/60" aria-hidden />}
        </p>
      )}
      <h2 id={id} className="text-balance text-3xl font-semibold leading-[1.1] tracking-tight text-white sm:text-4xl lg:text-5xl">
        {title}
      </h2>
      {intro && (
        <p className={`mt-5 text-pretty text-base leading-relaxed text-white/60 sm:text-lg ${centered ? "mx-auto max-w-2xl" : ""}`}>
          {intro}
        </p>
      )}
    </Reveal>
  );
}
