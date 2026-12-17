import type { Metadata } from "next";
import { PoolProfile } from "@/features/pool/pool-profile";

export const metadata: Metadata = { title: "Your pool · Poolsmith" };

export default function PoolPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <PoolProfile />
    </main>
  );
}
