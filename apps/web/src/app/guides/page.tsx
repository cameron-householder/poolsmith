import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { GUIDES } from "@/features/guides/content";

export const metadata: Metadata = {
  title: "Oklahoma pool season guides · Poolsmith",
  description:
    "Short checklists for opening, caring for and closing a pool through the Oklahoma year.",
};

export default function GuidesPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <PageHeader
        title="Season guides"
        subtitle="What to do, and when, through the Oklahoma pool year."
        actions={
          <Button variant="secondary" asChild>
            <Link href="/">Home</Link>
          </Button>
        }
      />
      <ul className="border-border border-t">
        {GUIDES.map((guide) => (
          <li key={guide.slug} className="border-border border-b py-4 last:border-0">
            <h2 className="text-section-title">
              <Link href={`/guides/${guide.slug}`} className="text-primary underline">
                {guide.title}
              </Link>
            </h2>
            <p className="text-muted mt-1">{guide.when}</p>
            <p className="mt-1">{guide.summary}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
