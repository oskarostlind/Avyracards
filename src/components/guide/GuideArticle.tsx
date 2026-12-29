import type { ReactNode } from "react";
import Link from "next/link";
import { AppStoreLink } from "@/components/app-store-link";
import { AccentCta, SecondaryCta } from "@/components/landing/ui";
import { JsonLd } from "@/components/seo/json-ld";
import { ALL_GUIDES, type Guide, type GuideTable } from "@/lib/guides/content";
import { articleSchema, breadcrumbSchema, faqSchema } from "@/lib/seo-schema";

/** Gör `[text](/sökväg)` till interna länkar; allt annat är ren text. */
function withLinks(text: string): ReactNode[] {
  return text.split(/(\[[^\]]+\]\(\/[^)]*\))/g).map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\((\/[^)]*)\)$/);
    if (!link) return part;
    return (
      <Link key={i} href={link[2]} className="font-semibold text-nordic-accent underline underline-offset-4 hover:text-nordic-accent/80">
        {link[1]}
      </Link>
    );
  });
}

function formatDate(isoDate: string) {
  return new Intl.DateTimeFormat("sv-SE", { dateStyle: "long", timeZone: "UTC" }).format(new Date(isoDate));
}

function Paragraphs({ items }: { items?: string[] }) {
  return <>{items?.map((text) => <p key={text}>{withLinks(text)}</p>)}</>;
}

function ComparisonTable({ table }: { table: GuideTable }) {
  return (
    // Rullar i sidled på smala skärmar. Fokuserbar så att det går med tangentbord.
    <div role="region" aria-label={table.caption} tabIndex={0} className="overflow-x-auto rounded-2xl border border-white/10">
      <table className="w-full min-w-[560px] border-collapse text-left text-[15px] leading-relaxed">
        <caption className="sr-only">{table.caption}</caption>
        <thead className="bg-white/[0.04] text-nordic-secondary">
          <tr>
            {table.columns.map((column, i) =>
              column ? (
                <th key={i} scope="col" className="px-4 py-3 font-bold">
                  {column}
                </th>
              ) : (
                <td key={i} />
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {table.rows.map(([label, ...cells]) => (
            <tr key={label} className="border-t border-white/10 align-top">
              <th scope="row" className="px-4 py-3 font-semibold text-nordic-secondary">
                {label}
              </th>
              {cells.map((cell, i) => (
                <td key={i} className="px-4 py-3">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const H2 = "text-2xl font-extrabold leading-tight tracking-[-0.02em] text-nordic-secondary md:text-3xl";

/**
 * Delad renderare för guidesidorna. Serverkomponent: hela texten, tabellen och
 * FAQ:n ska finnas i serverns HTML. `lang="sv"` sätts här eftersom guiderna är
 * på svenska även när resten av sajten visas på engelska.
 */
export function GuideArticle({ guide, example }: { guide: Guide; /** Visas direkt efter svaret. */ example?: ReactNode }) {
  const related = ALL_GUIDES.filter((other) => other.path !== guide.path && !other.omitFromRelated);

  return (
    <div lang="sv" className="bg-nordic-primary text-nordic-secondary selection:bg-nordic-accent/30">
      <JsonLd data={articleSchema(guide)} />
      <JsonLd data={faqSchema(guide.faq)} />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Start", path: "/" },
          { name: guide.shortTitle, path: guide.path },
        ])}
      />

      <article className="mx-auto max-w-3xl px-4 pb-20 pt-8 md:px-8 md:pt-14">
        <nav aria-label="Brödsmulor" className="text-[13px] text-slate-400">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="inline-flex min-h-[44px] items-center hover:text-nordic-accent">
                Start
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page">{guide.shortTitle}</li>
          </ol>
        </nav>

        <header className="mt-4 flex flex-col gap-5">
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] md:text-[56px]">{guide.h1}</h1>
          <p className="text-[13px] text-slate-400">
            Uppdaterad <time dateTime={guide.dateModified}>{formatDate(guide.dateModified)}</time>
          </p>
          <p className="text-lg leading-relaxed text-slate-200 md:text-xl">{guide.answer}</p>
        </header>

        {example}

        <div className="mt-12 flex flex-col gap-12">
          {guide.sections.map((section) => (
            <section key={section.heading} className="flex flex-col gap-4 text-[17px] leading-relaxed text-slate-300">
              <h2 className={H2}>{section.heading}</h2>
              <Paragraphs items={section.paragraphs} />
              {section.steps && (
                <ol className="list-decimal space-y-2 pl-6 marker:font-bold marker:text-nordic-accent">
                  {section.steps.map((step) => (
                    <li key={step}>{withLinks(step)}</li>
                  ))}
                </ol>
              )}
              {section.bullets && (
                <ul className="list-disc space-y-2 pl-6 marker:text-nordic-accent">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{withLinks(bullet)}</li>
                  ))}
                </ul>
              )}
              {section.table && <ComparisonTable table={section.table} />}
              <Paragraphs items={section.after} />
            </section>
          ))}

          <section className="flex flex-col gap-4">
            <h2 className={H2}>Vanliga frågor</h2>
            <dl className="border-t border-white/10">
              {guide.faq.map(({ question, answer }) => (
                <div key={question} className="border-b border-white/10 py-5">
                  <dt className="text-[17px] font-bold">{question}</dt>
                  <dd className="mt-2 text-[15px] leading-relaxed text-slate-400">{answer}</dd>
                </div>
              ))}
            </dl>
          </section>

          {guide.sources && (
            <section className="flex flex-col gap-3 text-[15px] leading-relaxed text-slate-400">
              <h2 className="text-xl font-extrabold tracking-[-0.02em] text-nordic-secondary">Källor</h2>
              <p>
                Prissidor, kontrollerade{" "}
                <time dateTime={guide.sources.checkedAt}>{formatDate(guide.sources.checkedAt)}</time>:
              </p>
              <ul className="flex flex-wrap gap-x-5">
                {guide.sources.links.map(({ label, url }) => (
                  <li key={url}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener nofollow"
                      className="inline-flex min-h-[44px] items-center underline underline-offset-4 hover:text-nordic-accent"
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="mt-14 flex flex-col items-start gap-5 rounded-3xl border border-white/10 bg-white/[0.04] p-7">
          <p className="text-2xl font-extrabold tracking-[-0.02em]">Skapa ditt eget digitala visitkort</p>
          <p className="text-[15px] leading-relaxed text-slate-400">
            Profil, QR-kod och Wallet-pass ingår gratis. NFC-kortet är valfritt.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <AccentCta href="/register">Skapa ditt visitkort gratis</AccentCta>
            <SecondaryCta href="/order">Beställ NFC-kort</SecondaryCta>
          </div>
          <AppStoreLink campaign="web-guide" className="min-h-[44px] text-sm" />
        </div>

        <nav aria-labelledby="las-ocksa" className="mt-14">
          <h2 id="las-ocksa" className="text-xl font-extrabold tracking-[-0.02em]">
            Läs också
          </h2>
          <ul className="mt-2">
            {related.map((other) => (
              <li key={other.path}>
                <Link
                  href={other.path}
                  className="inline-flex min-h-[44px] items-center font-semibold text-nordic-accent hover:text-nordic-accent/80"
                >
                  {other.shortTitle}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </article>
    </div>
  );
}
