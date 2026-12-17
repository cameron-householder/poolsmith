import { targetsFor } from "@poolsmith/chem";

// Placeholder home page. It calls the engine so the wiring is proven end to end.
export default function Home() {
  const ph = targetsFor({ surface: "plaster", sanitizer: "chlorine" }).pH;

  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-[28px] leading-8 font-semibold">Poolsmith</h1>
      <p className="text-muted mt-2 text-sm">
        Pool care for homeowners, and a direct line to local pool pros.
      </p>
      <section className="border-border bg-surface mt-8 rounded-lg border p-5">
        <h2 className="text-xl font-semibold">Ideal pH, plaster pool</h2>
        <p className="mt-2 text-4xl font-semibold" data-testid="ph-ideal">
          {ph.idealMin}–{ph.idealMax}
        </p>
      </section>
    </main>
  );
}
