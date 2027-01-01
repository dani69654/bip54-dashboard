import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs, PageHeader } from "@/components/PageHeader";
import { FAQ } from "@/lib/faq";
import { absoluteUrl } from "@/lib/site";

const title = "BIP54 FAQ: Bitcoin Consensus Cleanup questions answered";
const description =
  "Is BIP54 a soft fork? When does it activate? Do users need to do anything? Clear answers about the Bitcoin Consensus Cleanup and its four fixes.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/faq" },
  openGraph: { type: "article", url: absoluteUrl("/faq"), title, description },
  twitter: { title, description },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": absoluteUrl("/faq#faq"),
  url: absoluteUrl("/faq"),
  inLanguage: "en",
  mainEntity: FAQ.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a.join(" ") },
  })),
};

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-7xl px-5 pt-10 sm:px-8 sm:pt-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Breadcrumbs items={[{ name: "FAQ", href: "/faq" }]} />
      <PageHeader
        eyebrow="Frequently asked questions"
        title="BIP54 FAQ"
        lead="Short, sourced answers about the Bitcoin Consensus Cleanup soft fork: what it changes, who is affected, and where activation stands."
      />

      <div className="max-w-[50rem] border-b border-border">
        {FAQ.map((item) => (
          <details
            key={item.q}
            className="group border-t border-border py-6"
            open
          >
            <summary className="flex cursor-pointer list-none items-baseline justify-between gap-6 font-display text-xl font-bold hover:text-accent-text">
              <h2>{item.q}</h2>
              <span
                aria-hidden
                className="shrink-0 text-fg-subtle transition-transform group-open:rotate-45"
              >
                +
              </span>
            </summary>
            {item.a.map((p) => (
              <p key={p.slice(0, 40)} className="mt-4 max-w-[68ch] text-lg leading-[1.7] text-fg-muted">
                {p}
              </p>
            ))}
            {item.links ? (
              <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
                {item.links.map((link) => (
                  <Link
                    key={link.href + link.label}
                    href={link.href}
                    className="link"
                  >
                    {link.label}
                  </Link>
                ))}
              </p>
            ) : null}
          </details>
        ))}
      </div>
    </div>
  );
}
