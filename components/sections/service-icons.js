import {
  BrainCircuit,
  Camera,
  Megaphone,
  MonitorSmartphone,
  Palette,
  Search,
  ShoppingBag,
  Smartphone,
  Target,
  Sparkles,
} from "lucide-react";

/** Icon per service slug in lib/site-config.js. */
export const SERVICE_ICONS = {
  "web-development": MonitorSmartphone,
  ecommerce: ShoppingBag,
  "mobile-apps": Smartphone,
  "ai-automation": BrainCircuit,
  "social-media": Megaphone,
  "video-production": Camera,
  branding: Palette,
  "paid-advertising": Target,
  seo: Search,
};

export const serviceIcon = (slug) => SERVICE_ICONS[slug] || Sparkles;
