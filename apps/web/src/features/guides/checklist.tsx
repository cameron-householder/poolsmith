"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import type { GuideItem } from "./content";

/**
 * A checklist whose ticks are remembered in this browser (no account), per guide. Items are
 * stored by id, so improving a sentence later doesn't lose someone's ticks. With no storage
 * (private browsing) it still works for the visit.
 */
const key = (slug: string) => `poolsmith.guide.${slug}.v1`;
const EVENT = "poolsmith:guide";

let memory: Record<string, string> = {};

function read(slug: string): string {
  try {
    return window.localStorage.getItem(key(slug)) ?? memory[slug] ?? "[]";
  } catch {
    return memory[slug] ?? "[]";
  }
}

function write(slug: string, ids: string[]) {
  const text = JSON.stringify(ids);
  memory = { ...memory, [slug]: text };
  try {
    window.localStorage.setItem(key(slug), text);
  } catch {
    // Kept in memory for this visit.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(listener: () => void) {
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function parseTicked(text: string): Set<string> {
  try {
    const list: unknown = JSON.parse(text);
    return new Set(
      Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [],
    );
  } catch {
    return new Set();
  }
}

/** One section's checklist. */
export function Checklist({
  slug,
  heading,
  items,
}: {
  slug: string;
  heading: string;
  items: GuideItem[];
}) {
  const text = useSyncExternalStore(
    subscribe,
    () => read(slug),
    () => "[]",
  );
  const ticked = parseTicked(text);
  const doneHere = items.filter((i) => ticked.has(i.id)).length;

  function toggle(id: string) {
    const next = new Set(ticked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    write(slug, [...next]);
  }

  return (
    <div>
      <ul aria-label={`${heading}, ${doneHere} of ${items.length} done`}>
        {items.map((item) => {
          const id = `${slug}-${item.id}`;
          return (
            <li key={item.id} className="border-border border-b last:border-0">
              <label
                htmlFor={id}
                className="has-focus-visible:outline-primary flex min-h-11 cursor-pointer items-start gap-3 py-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
              >
                <input
                  id={id}
                  type="checkbox"
                  checked={ticked.has(item.id)}
                  onChange={() => toggle(item.id)}
                  className="accent-primary mt-0.5 size-5 shrink-0"
                />
                <span className={ticked.has(item.id) ? "text-muted line-through" : undefined}>
                  {item.text}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** How far through the whole guide, with a way to start again. */
export function GuideProgress({ slug, allIds }: { slug: string; allIds: string[] }) {
  const text = useSyncExternalStore(
    subscribe,
    () => read(slug),
    () => "[]",
  );
  const done = allIds.filter((id) => parseTicked(text).has(id)).length;
  return (
    <div className="flex items-center justify-between gap-3">
      <p data-testid="guide-progress" aria-live="polite">
        {done} of {allIds.length} done
      </p>
      {done > 0 && (
        <Button variant="text" onClick={() => write(slug, [])}>
          Start again
        </Button>
      )}
    </div>
  );
}
