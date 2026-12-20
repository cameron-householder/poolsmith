import Link from "next/link";
import { targetsFor, type Reading } from "@poolsmith/chem";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { idealText } from "@/features/pool/ideal-text";
import { Checklist, GuideProgress } from "./checklist";
import { GUIDES, type Guide } from "./content";

/** What each reading is, and what to aim for, for the two kinds of pool. Numbers from the engine. */
const AIM: { key: Reading; label: string }[] = [
  { key: "pH", label: "pH" },
  { key: "freeChlorine", label: "Free chlorine" },
  { key: "totalAlkalinity", label: "Alkalinity" },
  { key: "cyanuricAcid", label: "Stabilizer" },
];

function Aim() {
  // Surface changes calcium and water balance, not these four, so one surface stands for all.
  const chlorine = targetsFor({ surface: "plaster", sanitizer: "chlorine" });
  const salt = targetsFor({ surface: "plaster", sanitizer: "salt" });
  return (
    <section aria-labelledby="aim" className="border-border border-t py-6">
      <h2 id="aim" className="text-section-title">
        Where to aim
      </h2>
      <p className="text-muted mt-1">
        Ideal ranges for a pool with chlorine. Salt pools differ where noted. Calcium and water
        balance depend on your pool&apos;s surface, so yours are on your pool page.
      </p>
      <ul className="mt-2">
        {AIM.map(({ key, label }) => {
          const range = chlorine[key];
          const saltRange = salt[key];
          const differs = saltRange && range && idealText(saltRange) !== idealText(range);
          return (
            <li key={key} className="border-border border-b py-3 last:border-0">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-medium">{label}</span>
                <span className="text-right whitespace-nowrap">{range && idealText(range)}</span>
              </div>
              {differs && (
                <p className="text-muted text-small mt-1">Salt pool: {idealText(saltRange)}</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-muted text-small mt-2">
        Free chlorine here assumes the usual stabilizer level. Log a test and we&apos;ll adjust it
        for yours.
      </p>
    </section>
  );
}

/** One guide: what to do, in order, as checklists, with the ranges to aim for. */
export function GuidePage({ guide }: { guide: Guide }) {
  const allIds = guide.sections.flatMap((s) => s.items.map((i) => i.id));
  const others = GUIDES.filter((g) => g.slug !== guide.slug);

  return (
    <div>
      <PageHeader
        title={guide.title}
        subtitle={`${guide.when} in Oklahoma`}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/guides">All guides</Link>
          </Button>
        }
      />
      <p className="text-reading">{guide.intro}</p>
      <div className="mt-6">
        <Notice tone="info" title={guide.oklahoma.title}>
          <p>{guide.oklahoma.text}</p>
        </Notice>
      </div>

      <div className="border-border mt-6 border-t pt-6">
        <GuideProgress slug={guide.slug} allIds={allIds} />
      </div>

      {guide.sections.map((section, index) => (
        <section
          key={section.id}
          aria-labelledby={`s-${section.id}`}
          className="border-border border-t py-6"
        >
          <h2 id={`s-${section.id}`} className="text-section-title">
            {index + 1}. {section.heading}
          </h2>
          {section.intro && <p className="text-muted mt-1">{section.intro}</p>}
          <div className="mt-2">
            <Checklist slug={guide.slug} heading={section.heading} items={section.items} />
          </div>
        </section>
      ))}

      {guide.showRanges && <Aim />}

      <section className="border-border border-t py-6">
        <Notice tone="caution" title="Follow the product label">
          <p>
            This is general guidance. Always follow the label on every chemical, and your pool
            maker&apos;s and equipment maker&apos;s instructions. When the label and this page
            disagree, follow the label. A pool pro can look at your pool in person.
          </p>
        </Notice>
        <div className="flex flex-wrap items-center gap-3 pt-4">
          <Button asChild>
            <Link href="/pool/test">Log a test</Link>
          </Button>
        </div>
      </section>

      <nav aria-label="Other guides" className="border-border border-t py-6">
        <h2 className="text-section-title">Other guides</h2>
        <ul className="mt-2">
          {others.map((g) => (
            <li key={g.slug} className="border-border border-b py-3 last:border-0">
              <Link href={`/guides/${g.slug}`} className="text-primary font-medium underline">
                {g.title}
              </Link>
              <p className="text-muted text-small mt-1">{g.when}</p>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
