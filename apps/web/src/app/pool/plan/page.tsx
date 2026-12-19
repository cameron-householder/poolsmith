import type { Metadata } from "next";
import { PlanScreen } from "@/features/pool/plan-screen";

export const metadata: Metadata = { title: "Your plan · Poolsmith" };

export default function PlanPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <PlanScreen />
    </main>
  );
}
