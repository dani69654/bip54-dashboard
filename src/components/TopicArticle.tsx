import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { AttackTheater } from "@/components/AttackTheater";
import { Breadcrumbs, PageHeader } from "@/components/PageHeader";
import { BIP54 } from "@/lib/bip54";
import { absoluteUrl } from "@/lib/site";
import { TOPICS, TOPICS_UPDATED_AT, getTopic } from "@/lib/topics";

/**
 * Shared body for the explainer pages. Each topic has its own static route
 * folder (src/app/<slug>/) rather than a dynamic [topic] segment: OpenNext on
 * Cloudflare returned 404 for the prerendered pages of a dynamic segment with
 * dynamicParams = false.
 */

export function topicMetadata(slug: string): Metadata {
  const topic = getTopic(slug);
  if (!topic) return {};
  const path = `/${topic.slug}`;
  return {
    title: topic.title,
    description: topic.description,
    keywords: topic.keywords,
    alternates: { canonical: path },
    openGraph: {
      type: "article",
      url: absoluteUrl(path),
      title: topic.title,
      description: topic.description,
      modifiedTime: TOPICS_UPDATED_AT,
    },
    twitter: { title: topic.title, description: topic.description },
  };
}

export function TopicArticle({
  slug,
  figure,
}: {
  slug: string;
  /** Optional interactive figure rendered right after section `afterSection` (0-based). */
  figure?: { afterSection: number; node: ReactNode };
}) {
  const topic = getTopic(slug);
  if (!topic) notFound();

  const path = `/${topic.slug}`;
  const related = TOPICS.filter((t) => t.slug !== topic.slug);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    "@id": absoluteUrl(`${path}#article`),
    url: absoluteUrl(path),
    headline: topic.title,
    description: topic.description,
    inLanguage: "en",
    dateModified: TOPICS_UPDATED_AT,
    keywords: topic.keywords.join(", "),
    isPartOf: { "@id": absoluteUrl("/#website") },
    about: {
      "@type": "Thing",
      name: BIP54.title,
      sameAs: "https://github.com/bitcoin/bips/blob/master/bip-0054.md",
    },
    citation: topic.references.map((ref) => ({
      "@type": "CreativeWork",
      name: ref.title,
      url: ref.href,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="mx-auto max-w-7xl px-5 pt-10 sm:px-8 sm:pt-14">
        <Breadcrumbs items={[{ name: topic.label, href: path }]} />
        <PageHeader
          eyebrow={topic.eyebrow.split(" · ").at(-1)!}
          title={topic.title}
          lead={topic.tldr}
        />
        <dl className="mb-14 flex flex-wrap gap-x-14 gap-y-6">
          {topic.facts.map((fact) => (
            <div key={fact.label}>
              <dt className="text-[15px] text-fg-subtle">{fact.label}</dt>
              <dd className="mt-0.5 font-display text-2xl font-bold">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <section aria-label="The attack in 3D">
        <AttackTheater initial={topic.fixId} locked />
      </section>

      <div className="mx-auto grid max-w-7xl gap-x-20 gap-y-16 px-5 pt-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <article className="max-w-[46rem]">
          {topic.sections.map((section, index) => (
            <div key={section.heading}>
              <section className="mb-14">
                <h2 className="mb-5 text-balance font-display text-3xl font-bold">
                  {section.heading}
                </h2>
                {section.paragraphs.map((p) => (
                  <p
                    key={p.slice(0, 40)}
                    className="mb-5 text-pretty text-lg leading-[1.7] text-fg-muted"
                  >
                    {p}
                  </p>
                ))}
                {section.bullets ? (
                  <ul className="grid gap-3 pl-5 text-lg text-fg-muted [list-style:square] marker:text-accent">
                    {section.bullets.map((b) => (
                      <li key={b} className="pl-1 leading-[1.65]">
                        {b}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
              {figure && figure.afterSection === index ? figure.node : null}
            </div>
          ))}

          <section>
            <h2 className="mb-4 font-display text-2xl font-bold">Sources</h2>
            <ul className="grid gap-2.5">
              {topic.references.map((ref) => (
                <li key={ref.href}>
                  <a
                    href={ref.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link"
                  >
                    {ref.title}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </article>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <p className="mb-4 font-semibold">The other fixes</p>
          <ul className="grid">
            {related.map((t) => (
              <li key={t.slug} className="border-t border-border">
                <Link
                  href={`/${t.slug}`}
                  className="block py-3.5 text-fg-muted transition-colors hover:text-accent-text"
                >
                  {t.label}
                </Link>
              </li>
            ))}
            <li className="border-y border-border">
              <Link
                href="/faq"
                className="block py-3.5 text-fg-muted transition-colors hover:text-accent-text"
              >
                BIP54 FAQ
              </Link>
            </li>
          </ul>
        </aside>
      </div>
    </>
  );
}
