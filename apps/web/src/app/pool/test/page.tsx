import type { Metadata } from "next";
import { LogTestScreen } from "@/features/pool/log-test-screen";

export const metadata: Metadata = { title: "Log a test · Poolsmith" };

export default function LogTestPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <LogTestScreen />
    </main>
  );
}
