"use client";

import {
  Megaphone,
  Users,
  TrendingUp,
  MessageCircle,
  Globe,
  Cpu,
  Bot,
  BarChart,
  MonitorSmartphone,
  Layers,
} from "lucide-react";
import { CountUp } from "use-count-up";
import { useInView } from "react-intersection-observer";
import { Reveal, SectionHeading } from "./section-heading";

/** The ten vision pillars, grouped by what they do for a client's business. */
const STAGES = [
  {
    step: "Attract",
    blurb: "Get seen by the right people.",
    pillars: [
      { icon: Megaphone, title: "Awareness", text: "Strategic campaigns that make your brand recognisable." },
      { icon: Globe, title: "360° Marketing", text: "Social, ads, content and branding working as one plan." },
      { icon: MessageCircle, title: "Communication & PR", text: "A consistent voice across every channel and partner." },
    ],
  },
  {
    step: "Convert",
    blurb: "Turn attention into customers.",
    pillars: [
      { icon: Users, title: "Engagement", text: "Interactive experiences that build real relationships." },
      { icon: TrendingUp, title: "Sales", text: "Funnels and landing pages built to turn visits into revenue." },
      { icon: MonitorSmartphone, title: "Powerful Digital Presence", text: "Websites and social profiles that earn trust on sight." },
    ],
  },
  {
    step: "Scale",
    blurb: "Grow without growing headcount.",
    pillars: [
      { icon: Bot, title: "AI Automation", text: "Agents and workflows that take repetitive work off your team." },
      { icon: Cpu, title: "Digital Transformation", text: "Modern tools and systems your whole business runs on." },
      { icon: BarChart, title: "Data-Driven Growth", text: "Tracking and reporting that show what is actually working." },
      { icon: Layers, title: "Scalable Technology", text: "Custom platforms built to support the next stage." },
    ],
  },
];

const PROCESS = [
  { n: "01", title: "Discover", text: "We learn your business, audience and goals, and agree what success looks like." },
  { n: "02", title: "Plan & design", text: "A clear strategy, creative direction and timeline — before anything gets built." },
  { n: "03", title: "Build & launch", text: "We produce, develop and ship, keeping you in the loop at every milestone." },
  { n: "04", title: "Grow", text: "We measure, optimise and keep improving once you are live." },
];

const STATS = [
  { value: 5, label: "Years of experience" },
  { value: 50, label: "Happy clients" },
  { value: 15, label: "Team members" },
  { value: 10, label: "Awards won" },
  { value: 30, label: "Brands built" },
];

function Stats() {
  const [ref, inView] = useInView({ triggerOnce: true, threshold: 0.3 });
  return (
    <div ref={ref} className="mt-20 grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.06] md:grid-cols-5">
      {STATS.map((s, i) => (
        <div
          key={s.label}
          className={`flex flex-col items-center justify-center bg-[#070910] px-4 py-8 text-center sm:py-10 ${
            i === STATS.length - 1 ? "col-span-2 md:col-span-1" : ""
          }`}
        >
          <span className="text-4xl font-semibold tracking-tight text-white lg:text-5xl">
            <CountUp isCounting={inView} end={s.value} duration={2.2} />
            <span className="text-primary">+</span>
          </span>
          <span className="mt-2 text-sm text-white/50">{s.label}</span>
        </div>
      ))}
    </div>
  );
}

export function VisionSection() {
  return (
    <section aria-labelledby="approach-heading" className="relative overflow-hidden bg-[#05070d] py-24 sm:py-32">
      <div
        className="pointer-events-none absolute right-[-10%] top-0 h-[500px] w-[600px] rounded-full opacity-40 blur-[120px]"
        style={{ background: "radial-gradient(closest-side, rgba(234,184,119,0.18), transparent)" }}
        aria-hidden
      />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          id="approach-heading"
          eyebrow="Our approach"
          title="One team for every stage of your growth"
          intro="We combine creativity, technology and data around three things every business needs: to be seen, to be chosen, and to keep growing."
        />

        <div className="mt-16 grid gap-5 lg:grid-cols-3">
          {STAGES.map((stage, si) => (
            <Reveal key={stage.step} delay={si * 0.1} className="h-full">
              <div className="flex h-full flex-col rounded-3xl border border-white/[0.08] bg-[#02040a]/60 p-7 sm:p-8">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-2xl font-semibold tracking-tight text-white">{stage.step}</h3>
                  <span className="text-sm font-medium text-primary/80">0{si + 1}</span>
                </div>
                <p className="mt-1 text-white/50">{stage.blurb}</p>
                <ul className="mt-7 space-y-5">
                  {stage.pillars.map(({ icon: Icon, title, text }) => (
                    <li key={title} className="flex gap-4">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="h-[18px] w-[18px]" aria-hidden />
                      </span>
                      <div>
                        <p className="font-medium text-white">{title}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-white/50">{text}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>

        {/* How a project runs */}
        <div className="mt-24">
          <Reveal>
            <h3 className="text-center text-sm font-semibold uppercase tracking-[0.28em] text-white/40">How we work</h3>
          </Reveal>
          <ol className="relative mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            <div className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent lg:block" aria-hidden />
            {PROCESS.map((p, i) => (
              <Reveal as="li" key={p.n} delay={i * 0.08} className="relative">
                <span className="relative flex h-12 w-12 items-center justify-center rounded-full border border-primary/30 bg-[#05070d] text-sm font-semibold text-primary">
                  {p.n}
                </span>
                <p className="mt-5 text-lg font-semibold text-white">{p.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-white/50">{p.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>

        <Stats />
      </div>
    </section>
  );
}
