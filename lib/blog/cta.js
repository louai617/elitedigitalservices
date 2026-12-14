import { site } from '../site-config';

/** Service call-to-action per article, chosen from its category's services. */
const CTA = {
  'web-development': { en: ['Need a website for your business?', "Let's build it — fast, owned outright, and designed to convert."], ar: ['تحتاج موقعاً إلكترونياً لعملك؟', 'لنبنِه معاً — سريع، ملكك بالكامل، ومصمم ليحقق النتائج.'], button: { en: 'Explore web development', ar: 'اكتشف خدمات تطوير المواقع' } },
  'ai-automation': { en: ['Looking to automate your business?', 'Explore our AI solutions — agents, chatbots and workflow automation built around your team.'], ar: ['تبحث عن أتمتة أعمالك؟', 'اكتشف حلولنا في الذكاء الاصطناعي — وكلاء ذكيون وروبوتات محادثة وأتمتة للعمليات.'], button: { en: 'Explore AI solutions', ar: 'اكتشف حلول الذكاء الاصطناعي' } },
  seo: { en: ['Ready to grow your online presence?', 'Contact EMS about SEO and lead generation that compounds.'], ar: ['هل أنت مستعد لتنمية حضورك الرقمي؟', 'تواصل مع EMS لتحسين محركات البحث وتوليد العملاء المحتملين.'], button: { en: 'Explore SEO services', ar: 'اكتشف خدمات تحسين محركات البحث' } },
  'social-media': { en: ['Want social media that brings enquiries?', 'Talk to EMS about content and campaigns that convert.'], ar: ['تريد حضوراً على وسائل التواصل يجلب العملاء؟', 'تحدث مع EMS عن محتوى وحملات تحقق النتائج.'], button: { en: 'Explore social media marketing', ar: 'اكتشف التسويق عبر وسائل التواصل' } },
  'paid-advertising': { en: ['Want ad spend that pays for itself?', 'EMS builds Google and Meta campaigns with measurement first.'], ar: ['تريد إعلانات تحقق عائداً على الإنفاق؟', 'تبني EMS حملات Google وMeta مع قياس دقيق للنتائج.'], button: { en: 'Explore paid advertising', ar: 'اكتشف الإعلانات المدفوعة' } },
  branding: { en: ['Is your brand ready for its next stage?', 'EMS designs brand systems that stay consistent as you grow.'], ar: ['هل علامتك التجارية مستعدة للمرحلة القادمة؟', 'تصمم EMS هويات تبقى متناسقة مع نمو أعمالك.'], button: { en: 'Explore branding', ar: 'اكتشف خدمات الهوية' } },
  ecommerce: { en: ['Thinking about selling online?', 'EMS builds online stores with Qatar payments and delivery set up from day one.'], ar: ['تفكر في البيع عبر الإنترنت؟', 'تبني EMS متاجر إلكترونية مع بوابات الدفع والتوصيل في قطر جاهزة من اليوم الأول.'], button: { en: 'Explore e-commerce', ar: 'اكتشف حلول المتاجر الإلكترونية' } },
  'mobile-apps': { en: ['Need an app your customers will use?', 'EMS designs and builds iOS and Android apps you own outright.'], ar: ['تحتاج تطبيقاً يستخدمه عملاؤك فعلاً؟', 'تصمم EMS وتطور تطبيقات iOS وAndroid تملكها بالكامل.'], button: { en: 'Explore app development', ar: 'اكتشف تطوير التطبيقات' } },
  'video-production': { en: ['Want video that stops the scroll?', 'EMS shoots and edits reels, brand films and photography built for the platform they run on.'], ar: ['تريد فيديو يلفت الانتباه؟', 'تصور EMS وتحرر الريلز والأفلام التعريفية والصور المصممة للمنصة التي تُنشر عليها.'], button: { en: 'Explore video production', ar: 'اكتشف إنتاج الفيديو' } },
};
const DEFAULT = { en: ['Ready to grow your online presence?', 'Contact EMS — web, AI, branding and digital marketing for businesses in Qatar and the GCC.'], ar: ['هل أنت مستعد لتنمية حضورك الرقمي؟', 'تواصل مع EMS — مواقع وذكاء اصطناعي وهوية وتسويق رقمي للشركات في قطر والخليج.'], button: { en: 'Contact EMS', ar: 'تواصل مع EMS' } };

export function articleCta(article) {
  const lang = article.language === 'ar' ? 'ar' : 'en';
  const slug = (article.services || []).find((s) => CTA[s]) || serviceFromCategory(article.category);
  const c = CTA[slug] || DEFAULT;
  const service = site.services.find((s) => s.slug === slug);
  return { title: c[lang][0], text: c[lang][1], button: c.button[lang], href: service ? `/services/${service.slug}` : '/#contact' };
}

/** Older articles: map their category to a service. */
function serviceFromCategory(category) {
  return { 'web-development': 'web-development', 'ai-automation': 'ai-automation', 'digital-marketing': 'seo', 'social-media': 'social-media', 'paid-advertising': 'paid-advertising', 'branding-design': 'branding' }[category] || null;
}

export function relatedServices(article) {
  const slugs = article.services?.length ? article.services : [serviceFromCategory(article.category)].filter(Boolean);
  return site.services.filter((s) => slugs.includes(s.slug)).slice(0, 3);
}

export const UI = {
  en: { home: 'Home', insights: 'Insights', by: 'By', published: 'Published', updated: 'Updated', min: 'min read', toc: 'On this page', faq: 'Frequently asked questions', refs: 'Sources & references', related: 'Keep reading', services: 'How EMS can help', share: 'Share', talk: 'Talk to EMS', readIn: 'اقرأ بالعربية' },
  ar: { home: 'الرئيسية', insights: 'رؤى', by: 'بقلم', published: 'نُشر', updated: 'آخر تحديث', min: 'دقائق قراءة', toc: 'في هذه الصفحة', faq: 'الأسئلة الشائعة', refs: 'المصادر والمراجع', related: 'مقالات ذات صلة', services: 'كيف تساعدك EMS', share: 'شارك', talk: 'تحدث مع EMS', readIn: 'Read in English' },
};
