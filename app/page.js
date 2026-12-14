import Hero from "@/components/sections/hero";
import ServicesSection from "@/components/sections/Services";
import ProjectsSection from "@/components/sections/projects";
import { VisionSection } from "@/components/sections/Vision";
import ContactSection from "@/components/sections/contact";
import Footer from "@/components/sections/footer";

import { getPortfolio } from "@/lib/portfolio";

export default async function Home() {
  const projects = await getPortfolio();
  return (
    <main className="bg-[#02040a]">
      <div id="showcase">
        <Hero />
      </div>
      <div id="services">
        <ServicesSection />
      </div>
      <div id="projects">
        <ProjectsSection projects={projects} />
      </div>
      <div id="approach">
        <VisionSection />
      </div>
      <div id="contact">
        <ContactSection />
      </div>
      <Footer cta={false} />
    </main>
  );
}
