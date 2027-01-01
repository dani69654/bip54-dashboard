import type { Metadata } from "next";
import { Suspense } from "react";
import { SimulatorClient } from "@/components/simulator/SimulatorClient";
import { BIP54 } from "@/lib/bip54";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "BIP54 problem simulator",
  description:
    "Interactive labs for the four bugs BIP54 fixes: the timewarp attack, slow-to-validate blocks, 64-byte Merkle ambiguity and duplicate coinbases — with BIP54 rules on or off.",
  alternates: { canonical: "/simulator" },
  openGraph: {
    type: "article",
    url: absoluteUrl("/simulator"),
    title: "BIP54 problem simulator",
    description:
      "Guided labs for the timewarp attack, slow-to-validate blocks, Merkle ambiguity and duplicate coinbases.",
  },
  twitter: {
    title: "BIP54 problem simulator",
    description:
      "Guided labs for the four consensus bugs BIP54 closes, with the new rules on or off.",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  "@id": absoluteUrl("/simulator#app"),
  url: absoluteUrl("/simulator"),
  name: "BIP54 problem simulator",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any (web browser)",
  inLanguage: "en",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  description:
    "Interactive simulations of the timewarp attack, slow-to-validate blocks, Merkle tree ambiguity and duplicate coinbase transactions, with BIP54 consensus rules toggleable.",
  about: BIP54.fixes.map((fix) => ({ "@type": "Thing", name: fix.name })),
};

export default function SimulatorPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="mx-auto max-w-7xl px-5 pt-10 sm:px-8 sm:pt-14">
        <h1 className="font-display text-4xl font-extrabold leading-[1.06] sm:text-6xl">
          BIP54 problem simulator
        </h1>
        <p className="mb-10 mt-5 max-w-[62ch] text-lg text-fg-muted">
          Pick an attack and play it one step at a time. Move the slider to
          change its strength, and compare today&apos;s rules with BIP54.
        </p>
      </div>

      <Suspense fallback={<div className="h-[80svh] bg-stage" />}>
        <SimulatorClient />
      </Suspense>

      {/* Server-rendered so the scenario content is in the initial HTML. */}
      <section className="mx-auto max-w-7xl px-5 pt-24 sm:px-8">
        <h2 className="font-display text-3xl font-bold sm:text-4xl">
          What each scenario shows
        </h2>
        <div className="mt-8 grid gap-x-16 md:grid-cols-2">
          {BIP54.fixes.map((fix) => (
            <article key={fix.id} className="border-t border-border py-8">
              <h3 className="font-display text-xl font-bold">{fix.name}</h3>
              <p className="mt-3 text-fg-muted">{fix.summary}</p>
              <p className="mt-3 text-fg-muted">
                <span className="font-semibold text-danger">Risk: </span>
                {fix.impact}
              </p>
              <p className="mt-3 text-fg-muted">
                <span className="font-semibold text-success">BIP54: </span>
                {fix.fix}
              </p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
