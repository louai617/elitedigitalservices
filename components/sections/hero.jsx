"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Camera, Megaphone, MonitorSmartphone, BrainCircuit } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import { site } from "@/lib/site-config";
import Particles from "../magicui/particles";

const TICKER = [
  "Websites",
  "E-commerce",
  "Mobile Apps",
  "Social Media",
  "Reels & Video",
  "Photography",
  "Branding",
  "UI/UX Design",
  "Google & Meta Ads",
  "SEO",
  "AI Agents",
  "Chatbots",
  "Automation",
];

const TRUST = [
  { value: "50+", label: "Happy clients" },
  { value: "30+", label: "Brands built" },
  { value: "5+", label: "Years of craft" },
];

const ORBIT = [
  { icon: MonitorSmartphone, label: "Websites", className: "left-[-6%] top-[14%]" },
  { icon: Megaphone, label: "Social media", className: "right-[-10%] top-[22%]" },
  { icon: Camera, label: "Video & photo", className: "left-[-2%] bottom-[16%]" },
  { icon: BrainCircuit, label: "AI automation", className: "right-[-4%] bottom-[10%]" },
];

const ease = [0.22, 1, 0.36, 1];
const rise = (delay) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.8, delay, ease },
});

export default function Hero() {
  return (
    <section className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-[#02040a]">
      {/* Atmosphere: grid, gold glow, drifting particles. */}
      <div className="hero-grid absolute inset-0 -z-10" aria-hidden />
      <div
        className="absolute left-1/2 top-[-20%] -z-10 h-[720px] w-[1100px] -translate-x-1/2 rounded-full opacity-60 blur-[120px]"
        style={{ background: "radial-gradient(closest-side, rgba(234,184,119,0.28), transparent)" }}
        aria-hidden
      />
      <div className="absolute inset-0 -z-10 opacity-70" aria-hidden>
        <Particles className="h-full w-full" quantity={70} staticity={40} ease={60} color="#eab877" refresh />
      </div>

      <div className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-14 px-4 pb-10 pt-28 sm:px-6 sm:pt-32 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10 lg:pt-28">
        {/* Copy */}
        <div className="text-center lg:text-left">
          <motion.p
            {...rise(0.05)}
            className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-white/70 backdrop-blur lg:mx-0"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
            </span>
            Creative &amp; digital agency in Doha, Qatar
          </motion.p>

          <motion.h1
            {...rise(0.15)}
            className="mt-6 text-balance text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.035em] text-white sm:text-6xl lg:text-[4.6rem]"
          >
            We build digital experiences that <span className="text-gold">actually work.</span>
          </motion.h1>

          <motion.p
            {...rise(0.28)}
            className="mx-auto mt-6 max-w-xl text-pretty text-base leading-relaxed text-white/60 sm:text-lg lg:mx-0"
          >
            Websites, apps, social media, video, branding, ads and AI automation — one team that plans,
            builds and grows your brand, so you deal with one partner instead of five.
          </motion.p>

          <motion.div {...rise(0.4)} className="mt-9 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <Link
              href="#contact"
              className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-7 py-3.5 text-[15px] font-semibold text-primary-foreground shadow-[0_10px_40px_-10px_rgba(234,184,119,0.7)] transition hover:brightness-110 sm:w-auto"
            >
              Start your project
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
            <Link
              href="#projects"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-7 py-3.5 text-[15px] font-medium text-white transition hover:border-white/30 hover:bg-white/[0.07] sm:w-auto"
            >
              See our work
            </Link>
          </motion.div>

          <motion.dl {...rise(0.52)} className="mt-12 flex items-center justify-center gap-6 sm:gap-10 lg:justify-start">
            {TRUST.map((t, i) => (
              <div key={t.label} className={`flex flex-col ${i ? "border-l border-white/10 pl-6 sm:pl-10" : ""}`}>
                <dt className="order-2 mt-1 text-xs text-white/45 sm:text-sm">{t.label}</dt>
                <dd className="order-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">{t.value}</dd>
              </div>
            ))}
          </motion.dl>
        </div>

        {/* Brand mark with orbiting service chips — desktop only, the header carries the mark on phones. */}
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.1, delay: 0.2, ease }}
          className="relative mx-auto hidden aspect-square w-full max-w-[460px] lg:block"
          aria-hidden
        >
          <div className="absolute inset-[6%] rounded-full border border-white/[0.06]" />
          <div className="absolute inset-[18%] rounded-full border border-dashed border-primary/20 animate-spin-slow" />
          <div
            className="absolute inset-[22%] rounded-full blur-3xl"
            style={{ background: "radial-gradient(circle, rgba(234,184,119,0.35), transparent 70%)" }}
          />
          <motion.div
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-[27%]"
          >
            <LogoMark className="h-full w-full drop-shadow-[0_0_40px_rgba(234,184,119,0.35)]" />
          </motion.div>

          {ORBIT.map(({ icon: Icon, label, className }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: [0, i % 2 ? 8 : -8, 0] }}
              transition={{
                opacity: { delay: 0.7 + i * 0.12, duration: 0.6 },
                y: { delay: 0.7 + i * 0.12, duration: 5 + i, repeat: Infinity, ease: "easeInOut" },
              }}
              className={`absolute flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#0b0d14]/80 px-3.5 py-2.5 text-sm font-medium text-white shadow-2xl backdrop-blur-md ${className}`}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Icon className="h-4 w-4" />
              </span>
              {label}
            </motion.div>
          ))}
        </motion.div>
      </div>

      {/* Service ticker */}
      <div className="marquee-mask relative border-y border-white/[0.06] bg-white/[0.015] py-5">
        <div className="flex w-max animate-marquee gap-10 pr-10" aria-hidden>
          {[...TICKER, ...TICKER].map((s, i) => (
            <span key={i} className="flex items-center gap-10 whitespace-nowrap text-sm font-medium uppercase tracking-[0.2em] text-white/40">
              {s}
              <span className="h-1 w-1 rounded-full bg-primary/60" />
            </span>
          ))}
        </div>
        <p className="sr-only">{site.name} services: {TICKER.join(", ")}.</p>
      </div>
    </section>
  );
}
