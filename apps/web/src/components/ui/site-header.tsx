"use client";

import { BookOpen, Droplets, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

/**
 * The one header on every page (docs/DESIGN.md §4): the name, which goes home, and the places to
 * go. Each place has an icon and a word. The current one is marked for screen readers and by weight.
 */
const PLACES: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/pool", label: "Pool", icon: Droplets },
  { href: "/guides", label: "Guides", icon: BookOpen },
];

export function SiteHeader() {
  const pathname = usePathname();
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="border-border bg-surface border-b">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4"
      >
        <Link
          href="/"
          aria-current={pathname === "/" ? "page" : undefined}
          className="text-section-title focus-visible:outline-primary flex min-h-11 items-center rounded-md py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Poolsmith
        </Link>
        <ul className="flex items-center gap-1">
          {PLACES.map(({ href, label, icon: Icon }) => {
            const current = isCurrent(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "focus-visible:outline-primary flex min-h-11 items-center gap-2 rounded-md px-3 focus-visible:outline-2 focus-visible:outline-offset-2",
                    current
                      ? "bg-sunken font-semibold"
                      : "text-muted hover:bg-sunken hover:text-ink",
                  )}
                >
                  <Icon aria-hidden className="size-5" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
