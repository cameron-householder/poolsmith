import type { Metadata } from "next";
import { HistoryScreen } from "@/features/pool/history-screen";

export const metadata: Metadata = { title: "History · Poolsmith" };

export default function HistoryPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <HistoryScreen />
    </main>
  );
}
