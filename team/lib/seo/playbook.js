/**
 * Search-led topic playbook: formats people in the Gulf actually search with
 * commercial intent, crossed with EMS services, local industries and the
 * seasonal calendar. News is one input; this is the backbone.
 */
export const FORMATS = [
  { id: "cost_guide", label: "Cost / price guide", intent: "commercial", example: "How much does a website cost in Qatar? (2026 price guide)" },
  { id: "how_to_choose", label: "How to choose / hire", intent: "commercial", example: "How to choose a web development company in Doha" },
  { id: "comparison", label: "X vs Y comparison", intent: "commercial", example: "Shopify vs WooCommerce vs a custom store for Qatar businesses" },
  { id: "industry_playbook", label: "Industry playbook", intent: "commercial", example: "Website and booking system for clinics in Qatar: what patients expect" },
  { id: "problem", label: "Problem → fix", intent: "informational", example: "Why your Qatar business doesn't show up on Google (and how to fix it)" },
  { id: "how_to", label: "Step-by-step how-to", intent: "informational", example: "How to set up a WhatsApp Business chatbot in Qatar" },
  { id: "checklist", label: "Checklist / template", intent: "informational", example: "Website launch checklist for Qatar businesses (free template)" },
  { id: "local_practical", label: "Local practical guide", intent: "informational", example: "Payment gateways for online stores in Qatar compared" },
  { id: "seasonal", label: "Seasonal / calendar", intent: "commercial", example: "Ramadan marketing campaign ideas for Qatar brands" },
];

export const DEFAULT_INDUSTRIES = [
  "clinics and dental", "restaurants and cafés", "real estate developers and brokers", "retail and e-commerce", "hotels and hospitality",
  "gyms and fitness studios", "salons and beauty clinics", "schools and training centres", "law firms and consultancies",
  "construction and contracting", "logistics and trading", "car dealerships", "startups", "government and semi-government entities",
];

/**
 * Seasonal moments. Fixed-date events repeat every year; Islamic dates move,
 * so they are listed with approximate dates (confirm with the moon sighting).
 * Format, one per line in Settings: YYYY-MM-DD | Event | note   or   MM-DD | Event (every year)
 */
export const DEFAULT_CALENDAR = [
  "12-18 | Qatar National Day | biggest local marketing moment",
  "11-27 | White Friday / Black Friday | last Friday of November, check yearly",
  "02-10 | Qatar National Sports Day | second Tuesday of February, check yearly",
  "03-21 | Mother's Day (Arab world)",
  "08-25 | Back to school",
  "11-01 | Winter & tourism season starts",
  "07-01 | Summer sales season",
  "2027-02-08 | Ramadan begins (approx.) | confirm moon sighting",
  "2027-03-10 | Eid al-Fitr (approx.)",
  "2027-05-16 | Eid al-Adha (approx.)",
  "2028-01-28 | Ramadan begins (approx.) | confirm moon sighting",
].join("\n");

/** Events in the next `days` days (default ~10 weeks, the useful lead time for seasonal content). */
export function upcomingEvents(calendarText, { days = 75, now = new Date() } = {}) {
  const out = [];
  const today = new Date(now.toLocaleDateString("en-CA", { timeZone: "Asia/Qatar" }) + "T00:00:00Z");
  for (const line of String(calendarText || "").split("\n")) {
    const [when, name, note] = line.split("|").map((s) => s?.trim());
    if (!when || !name) continue;
    const dates = /^\d{4}-\d{2}-\d{2}$/.test(when)
      ? [new Date(`${when}T00:00:00Z`)]
      : /^\d{2}-\d{2}$/.test(when)
        ? [0, 1].map((y) => new Date(`${today.getUTCFullYear() + y}-${when}T00:00:00Z`))
        : [];
    for (const d of dates) {
      const inDays = Math.round((d - today) / 864e5);
      if (inDays >= 0 && inDays <= days) out.push({ name, date: d.toISOString().slice(0, 10), inDays, note: note || "" });
    }
  }
  return out.sort((a, b) => a.inDays - b.inDays);
}

/** Momentum for a seasonal topic: the closer the event (inside the publishing window), the higher. */
export function seasonalMomentum(inDays) {
  if (inDays == null) return null;
  return inDays <= 14 ? 100 : inDays <= 30 ? 85 : inDays <= 45 ? 70 : 55;
}
