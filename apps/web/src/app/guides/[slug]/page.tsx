import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GUIDES, guideBySlug } from "@/features/guides/content";
import { GuidePage } from "@/features/guides/guide-page";

// Every guide is built ahead of time, so it loads fast and search engines read plain HTML.
export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const guide = guideBySlug((await params).slug);
  return guide ? { title: `${guide.title} · Poolsmith`, description: guide.summary } : {};
}

export default async function GuideRoute({ params }: { params: Promise<{ slug: string }> }) {
  const guide = guideBySlug((await params).slug);
  if (!guide) notFound();
  return (
    <main className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <GuidePage guide={guide} />
    </main>
  );
}
