"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { MagicCard } from "@/components/magicui/magic-card";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { SectionHeading } from "@/components/sections/section-heading";

import TechStackItem from "@/components/projects/TechStackItem";
import VideoPoster from "@/components/projects/VideoPoster";
import { filters } from "@/lib/projects-data";
import { canOptimise } from "@/lib/image-hosts";

/** Portfolio grid; `projects` comes from lib/portfolio.js (the CRM) via the page. */
export default function ProjectsSection({ projects = [] }) {
  const [activeFilter, setActiveFilter] = useState("all");
  const [expandedProjects, setExpandedProjects] = useState(new Set());
  const [showAll, setShowAll] = useState(false);
  const INITIAL = 6;

  const filteredProjects = useMemo(() => {
    if (activeFilter === "all") return projects;
    return projects.filter((project) => project.category === activeFilter);
  }, [activeFilter, projects]);

  const availableFilters = useMemo(() => {
    return filters.filter((filter) => {
      if (filter.id === "all") return true;
      return projects.some((project) => project.category === filter.id);
    });
  }, [projects]);

  const handleFilterChange = (filterId) => {
    setActiveFilter(filterId);
    setShowAll(false);
  };

  const visibleProjects = showAll ? filteredProjects : filteredProjects.slice(0, INITIAL);
  const hiddenCount = filteredProjects.length - visibleProjects.length;

  const toggleTechStack = (slug) => {
    setExpandedProjects((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(slug)) {
        newSet.delete(slug);
      } else {
        newSet.add(slug);
      }
      return newSet;
    });
  };

  return (
    <section aria-labelledby="projects-heading" className="bg-[#02040a] px-4 py-24 sm:px-6 sm:py-32">
      <div className="max-w-7xl mx-auto">
        <SectionHeading
          id="projects-heading"
          eyebrow="Selected work"
          title="Work we're proud of"
          intro="Websites, stores, apps, brands and films for clients across Qatar and beyond."
          className="mb-12"
        />

        {/* Filters */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="flex flex-wrap justify-center gap-2 sm:gap-3 mb-8 sm:mb-12 px-2"
        >
          {availableFilters.map((filter) => {
            const Icon = filter.icon;
            return (
              <button
                key={filter.id}
                onClick={() => handleFilterChange(filter.id)}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-6 py-2 sm:py-3 rounded-full text-xs sm:text-sm font-medium transition-all duration-300 ${
                  activeFilter === filter.id
                    ? "bg-primary text-primary-foreground shadow-[0_8px_30px_-10px_rgba(234,184,119,0.7)]"
                    : "border border-white/10 bg-white/[0.03] text-white/60 hover:border-white/25 hover:text-white"
                }`}
              >
                <Icon size={14} className="sm:w-4 sm:h-4" />
                <span className="hidden sm:inline">{filter.label}</span>
                <span className="sm:hidden">
                  {filter.id === "all" ? "All" :
                   filter.id === "web" ? "Web" :
                   filter.id === "ecommerce" ? "Store" :
                   filter.id === "ai" ? "AI" :
                   filter.id === "design" ? "Design" :
                   filter.id === "video" ? "Video" :
                   filter.id === "blockchain" ? "Web3" :
                   filter.id === "automation" ? "Tools" : filter.label}
                </span>
              </button>
            );
          })}
        </motion.div>

        {/* Projects Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-4 sm:gap-6">
          <AnimatePresence mode="popLayout">
            {visibleProjects.map((project, index) => (
              <motion.div
                key={project.slug}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{
                  duration: 0.25,
                  delay: Math.min(index * 0.03, 0.3),
                  layout: { duration: 0.3 },
                }}
                className="w-full"
              >
                <Link href={`/projects/${project.slug}`} className="block h-full">
                  <MagicCard
                    className="group h-full overflow-hidden rounded-2xl sm:rounded-3xl border border-white/[0.08] transition-transform duration-300 hover:-translate-y-1 active:scale-[0.99]"
                    gradientSize={220}
                    gradientFrom="#eab877"
                    gradientTo="#d6a46a"
                    gradientColor="#1a1408"
                    gradientOpacity={0.5}
                  >
                    <div className="p-4 sm:p-6 h-full flex flex-col">
                      {/* Banner */}
                      <div className="relative mb-3 sm:mb-4 rounded-lg sm:rounded-xl overflow-hidden bg-muted aspect-video">
                        {project.project.banner ? (
                          <Image
                            src={project.project.banner}
                            alt={project.title}
                            fill
                            unoptimized={!canOptimise(project.project.banner)}
                            className="object-cover transition-transform duration-700 group-hover:scale-105"
                            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                            loading="lazy"
                          />
                        ) : project.videoGroups?.[0]?.videos?.length ? (
                          <VideoPoster
                            video={project.videoGroups[0].videos[0]}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                        ) : null}
                      </div>

                      {/* Content */}
                      <div className="flex-1 flex flex-col">
                        <h3 className="text-base sm:text-lg font-semibold mb-2 text-foreground line-clamp-1">
                          {project.title}
                        </h3>

                        <p className="text-xs sm:text-sm text-muted-foreground mb-3 sm:mb-4 flex-1 line-clamp-3">
                          {project.description}
                        </p>

                        {/* Tech Stack */}
                        <div className="mb-3 sm:mb-4">
                          <div className="flex flex-wrap gap-1.5">
                            {project.tech
                              .slice(0, expandedProjects.has(project.slug) ? project.tech.length : 2)
                              .map((tech) => (
                                <TechStackItem key={tech} tech={tech} />
                              ))}
                            {project.tech.length > 2 && !expandedProjects.has(project.slug) && (
                              <button
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  toggleTechStack(project.slug);
                                }}
                                className="flex items-center px-2 py-1 bg-muted/50 text-xs rounded-md text-muted-foreground border border-border/50 hover:bg-muted transition-colors cursor-pointer relative z-10"
                              >
                                +{project.tech.length - 2}
                              </button>
                            )}
                            {expandedProjects.has(project.slug) && project.tech.length > 2 && (
                              <button
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  toggleTechStack(project.slug);
                                }}
                                className="flex items-center px-2 py-1 bg-muted/50 text-xs rounded-md text-muted-foreground border border-border/50 hover:bg-muted transition-colors cursor-pointer relative z-10"
                              >
                                Show less
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Links */}
                        <div className="flex items-center gap-3 mt-auto pt-4 border-t border-border/50">
                          <span className="text-sm font-medium text-primary flex items-center gap-1">
                            View project <ArrowUpRight size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </MagicCard>
                </Link>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {hiddenCount > 0 && (
          <div className="mt-12 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-7 py-3.5 text-[15px] font-medium text-white transition hover:border-primary/50 hover:bg-white/[0.06]"
            >
              Show all {filteredProjects.length} projects
              <ChevronDown className="h-4 w-4 text-primary transition-transform group-hover:translate-y-0.5" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
