import Link from 'next/link';
import { site } from '@/lib/site-config';
import Footer from '@/components/sections/footer';

export const metadata = {
  title: 'Privacy Policy',
  description: `How ${site.fullName} collects, uses and protects personal information.`,
  alternates: { canonical: '/privacy' },
};

const UPDATED = '9 December 2026';

function Section({ title, children }) {
  return (
    <section className="mt-10">
      <h2 className="mb-4 text-xl font-semibold text-foreground sm:text-2xl">{title}</h2>
      <div className="space-y-4 leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <>
      <main className="min-h-screen bg-background px-4 pb-20 pt-28 sm:pt-32">
        <article className="mx-auto max-w-3xl">
          <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted-foreground">
            <Link href="/" className="hover:text-primary">Home</Link>
            <span className="mx-2" aria-hidden="true">/</span>
            <span className="text-foreground">Privacy Policy</span>
          </nav>
          <h1 className="mb-3 text-4xl font-bold text-foreground sm:text-5xl">Privacy Policy</h1>
          <p className="text-sm text-muted-foreground">Last updated: {UPDATED}</p>

          <p className="mt-8 leading-relaxed text-muted-foreground">
            This policy explains how {site.fullName} (“EMS”, “we”, “us”), based in Doha, Qatar, handles personal information
            when you use <strong className="text-foreground">elitemedia.qa</strong> and our staff and client workspace at{' '}
            <strong className="text-foreground">team.elitemedia.qa</strong>.
          </p>

          <Section title="Information we collect">
            <p><strong className="text-foreground">Contact and enquiry forms.</strong> When you contact us we receive the details you enter — typically your name, email address, phone number, company and message. We use them only to reply to you and discuss your project.</p>
            <p><strong className="text-foreground">Client and staff accounts.</strong> If we give you an account on team.elitemedia.qa, we store your name, email address, a securely hashed password and the project information you and our team add (messages, files, approvals).</p>
            <p><strong className="text-foreground">Technical data.</strong> Our servers keep standard logs (such as IP address, browser type and the pages requested) for security and to keep the site running. We do not use advertising or tracking cookies. Signed-in workspace users receive a single session cookie that keeps them logged in.</p>
          </Section>

          <Section title="Google user data">
            <p>Our internal SEO tools can connect, with our own team's permission, to Google Search Console using Google sign-in. When connected, we request <strong className="text-foreground">read-only</strong> access to Search Console performance data for websites we own (search queries, clicks, impressions, click-through rate, average position, page, country and device).</p>
            <p>We use this data only to measure and improve the search performance of our own websites and content. We do not sell it, share it with third parties, use it for advertising, or use it to train AI models. Access tokens are stored encrypted on our server, and access can be revoked at any time from the account's Google security settings (myaccount.google.com/permissions) or by disconnecting it in our workspace, after which the stored token is deleted.</p>
            <p>Our use of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
          </Section>

          <Section title="How we share information">
            <p>We do not sell personal information. We share it only with service providers that help us operate — for example our hosting provider, and the messaging service that delivers enquiry notifications to our team — and only as needed to provide our services, or where the law requires it.</p>
          </Section>

          <Section title="How long we keep it">
            <p>We keep enquiry details for as long as needed to respond and to manage any resulting work, and account and project data for the duration of the working relationship and any period required for legal or accounting purposes. You can ask us to delete your information at any time.</p>
          </Section>

          <Section title="Security">
            <p>We protect information with encrypted connections (HTTPS), hashed passwords, encrypted storage of access tokens, access controls based on roles, and regular backups. No system is perfectly secure, but we take reasonable measures to protect your data.</p>
          </Section>

          <Section title="Your rights">
            <p>You can ask to access, correct or delete the personal information we hold about you, or object to how we use it. Contact us using the details below and we will respond within a reasonable time.</p>
          </Section>

          <Section title="Contact">
            <p>{site.fullName}, Doha, Qatar — <a href={`mailto:${site.contact.email}`} className="text-primary underline underline-offset-4">{site.contact.email}</a></p>
            <p>We may update this policy from time to time; the date at the top shows the latest version.</p>
          </Section>
        </article>
      </main>
      <Footer />
    </>
  );
}
