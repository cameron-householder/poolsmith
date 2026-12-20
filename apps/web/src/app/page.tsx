import { targetsFor } from "@poolsmith/chem";
import { PageHeader } from "@/components/ui/page-header";
import { HomeActions } from "@/features/pool/home-actions";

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
      <HomeActions />
    </main>
  );
}
