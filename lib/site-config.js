/**
 * Single source of truth for Elite Media Solutions (EMS) brand facts.
 *
 * Anything that states the company name, the logo path, the public URL or the
 * contact details reads from here. Do not restate these inline elsewhere — a
 * rebrand should only ever touch this file plus the asset in /public.
 */

export const site = {
  /** Full legal/marketing name. Use on first mention and in metadata. */
  name: 'Elite Media Solutions',
  /** Abbreviation. Use for compact UI, Telegram subjects, chart labels. */
  shortName: 'EMS',
  /** Name + abbreviation, for the first mention on a page. */
  fullName: 'Elite Media Solutions (EMS)',

  tagline: 'We Build Digital Experiences That Actually Work',
  description:
    'Elite Media Solutions (EMS) builds high-performance websites, AI automation, branding and digital campaigns for businesses in Qatar and across the GCC.',

  /**
   * Canonical production origin. Overridable per environment so preview
   * deployments generate correct canonicals and sitemap URLs.
   */
  url: (process.env.NEXT_PUBLIC_SITE_URL || 'https://elitemedia.qa').replace(/\/$/, ''),

  /**
   * Official EMS mark: the gold-gradient viewfinder, vector source in
   * public/ems-logo.svg (PNGs rendered from it).
   *
   * `logo` is the mark on a transparent background, so it sits on any dark
   * surface without a visible panel behind it. `icon` keeps the official
   * "reversed on ink" presentation, which is what a favicon or app tile wants.
   * Both are square (1:1) — size them equally in both dimensions.
   */
  logo: {
    src: '/ems-logo.png',
    alt: 'Elite Media Solutions (EMS)',
  },
  icon: '/ems-icon.png',

  /**
   * Colours sampled from the official artwork. Recorded here as the canonical
   * brand values; the site's own palette lives in app/globals.css.
   */
  brand: {
    ink: '#0A0A0C',
    bone: '#F6F4F0',
    gold: '#EAB877',
    goldLight: '#FFCC87',
    goldDeep: '#D6A46A',
  },

  /** Open Graph fallback image, used when an article has no image of its own. */
  ogImage: '/og-image.png',

  contact: {
    email: 'info@elitemedia.qa',
    locations: ['Doha, Qatar'],
  },

  social: {
    instagram: 'https://instagram.com/elitemedia.qa',
  },

  /**
   * Service pages. These back both the /services/[slug] routes and the blog's
   * automatic internal linking — `keywords` drive the anchor matching.
   */
  services: [
    {
      slug: 'web-development',
      title: 'Web Development',
      summary:
        'Websites and web applications built to perform — fast, accessible, and owned outright.',
      description:
        'We build robust, full-stack websites and web applications on modern frameworks like Next.js and React. One-time investment, lifetime ownership — no vendor lock-in and no recurring platform fees. Every build is measured on the things that matter commercially: load speed, conversion path, and how easily your team can keep it up to date.',
      offerings: [
        'Marketing sites and high-converting landing pages',
        'Enterprise-grade full-stack web applications',
        'Booking systems, client portals and dashboards',
        'Performance, accessibility and technical SEO work',
      ],
      keywords: ['website', 'web development', 'web design', 'landing page', 'web app'],
    },
    {
      slug: 'ecommerce',
      title: 'E-commerce Development',
      summary: 'Online stores that are fast to browse, easy to manage, and built to sell.',
      description:
        'We build e-commerce stores on Shopify, WooCommerce or a fully custom stack, depending on what the business actually needs. Local payment gateways, delivery and inventory are set up properly from day one, and the store is designed around the path from product page to paid order — not just how the homepage looks.',
      offerings: [
        'Shopify, WooCommerce and custom storefronts',
        'Qatar payment gateways and delivery integration',
        'Product, inventory and order management setup',
        'Conversion-focused product and checkout pages',
      ],
      keywords: ['ecommerce', 'e-commerce', 'online store', 'shopify', 'woocommerce'],
    },
    {
      slug: 'mobile-apps',
      title: 'Mobile App Development',
      summary: 'iOS and Android apps your customers keep on their home screen.',
      description:
        'We design and build native and cross-platform mobile apps for iOS and Android — from booking and loyalty apps to internal tools. You own the code outright, with no per-user licensing, and we handle the path from prototype to App Store and Google Play release.',
      offerings: [
        'Cross-platform iOS and Android apps',
        'Mobile UI/UX design and prototyping',
        'Booking, loyalty and customer-account features',
        'App Store and Google Play launch support',
      ],
      keywords: ['mobile app', 'app development', 'ios app', 'android app'],
    },
    {
      slug: 'ai-automation',
      title: 'AI & Automation',
      summary:
        'Practical automation that removes repetitive work without removing the human touch.',
      description:
        'We design and deploy AI agents, chatbots and workflow automation around the processes that actually cost your team time — enquiry handling, qualification, quoting, follow-up and reporting. The aim is not novelty; it is fewer manual steps between a customer reaching out and someone useful responding.',
      offerings: [
        'Custom chatbots and AI assistants',
        'Lead capture, routing and follow-up automation',
        'Document, quoting and reporting workflows',
        'Integration with your existing tools and CRM',
      ],
      keywords: ['ai automation', 'ai agent', 'automation', 'chatbot', 'workflow automation'],
    },
    {
      slug: 'social-media',
      title: 'Social Media Marketing',
      summary: 'Content and campaigns that turn an audience into enquiries.',
      description:
        'We plan, produce and run social content for brands that need the channel to do more than look busy. That means a content system your team can sustain, creative built for the platform it runs on, and a clear line between what gets posted and what gets booked.',
      offerings: [
        'Content strategy and monthly planning',
        'Short-form video and static creative production',
        'Community management and response handling',
        'Performance reporting tied to enquiries, not just reach',
      ],
      keywords: ['social media', 'instagram', 'content marketing', 'social media marketing'],
    },
    {
      slug: 'video-production',
      title: 'Video Production & Photography',
      summary: 'Films, reels and photography that make people stop scrolling.',
      description:
        'We script, shoot and edit video and photography for brands, clinics, restaurants and real estate — from short-form reels built for Instagram and TikTok to brand films, product shoots and event coverage. Every piece is planned around where it will run and what it needs the viewer to do next.',
      offerings: [
        'Reels and short-form video for social media',
        'Brand films, interviews and testimonials',
        'Product, food and real-estate photography',
        'Motion graphics, editing and colour grading',
      ],
      keywords: ['video production', 'videography', 'photography', 'reels', 'video editing'],
    },
    {
      slug: 'branding',
      title: 'Branding & Design',
      summary: 'Brand systems that stay consistent as the business grows.',
      description:
        'We craft brand identities that hold up beyond the logo file — naming, tone of voice, visual identity and the design system that lets a small team apply it consistently across every touchpoint, from a pitch deck to a shopfront.',
      offerings: [
        'Brand identity and visual systems',
        'Logo, typography and colour direction',
        'Brand guidelines your team can actually follow',
        'UI/UX and design systems for digital products',
      ],
      keywords: ['branding', 'brand identity', 'logo design', 'visual identity'],
    },
    {
      slug: 'paid-advertising',
      title: 'Paid Advertising',
      summary: 'Ad spend pointed at the offers and audiences that convert.',
      description:
        'We build and manage paid campaigns across Google and Meta with the measurement in place first. Most underperforming ad accounts are not a creative problem — they are a tracking, targeting or landing-page-match problem, and that is where we start.',
      offerings: [
        'Google Ads and Meta Ads campaign management',
        'Conversion tracking and measurement setup',
        'Landing page and message-match optimisation',
        'Budget planning and ongoing performance review',
      ],
      keywords: ['paid ads', 'google ads', 'meta ads', 'ppc', 'paid advertising'],
    },
    {
      slug: 'seo',
      title: 'SEO & Lead Generation',
      summary: 'Organic visibility that compounds, and a pipeline that follows from it.',
      description:
        'We work on the technical foundations, the content, and the conversion path together — because ranking for a term you cannot convert is not a result. Our focus is specific, high-intent search demand rather than broad vanity keywords.',
      offerings: [
        'Technical SEO audits and fixes',
        'Keyword and search-intent research',
        'Content strategy and ongoing publishing',
        'Local search visibility for Qatar and the GCC',
      ],
      keywords: ['seo', 'search engine optimization', 'lead generation', 'organic traffic'],
    },
  ],
};

export default site;
