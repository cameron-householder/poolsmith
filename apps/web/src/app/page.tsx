import Link from "next/link";
import { targetsFor } from "@poolsmith/chem";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

// Placeholder home page. It calls the engine so the wiring is proven end to end.
export default function Home() {
  const ph = targetsFor({ surface: "plaster", sanitizer: "chlorine" }).pH;

  return (
    <main className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <PageHeader
        title="Poolsmith"
        subtitle="Pool care for homeowners, and a direct line to local pool pros."
      />
      <section className="border-border border-t py-6">
        <h2 className="text-section-title">Ideal pH, plaster pool</h2>
        <p className="text-reading mt-2" data-testid="ph-ideal">
          {ph.idealMin}–{ph.idealMax}
        </p>
      </section>
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild>
          <Link href="/pool">Set up your pool</Link>
        </Button>
        <Button variant="secondary" asChild>
          <Link href="/guides">Season guides</Link>
        </Button>
      </div>
    </main>
  );
}
