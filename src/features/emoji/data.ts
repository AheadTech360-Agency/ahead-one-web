"use client";

import { useEffect, useState } from "react";
import { buildCategories, type Category } from "./logic";

/*
 * The emoji data loads on demand: this dynamic import becomes its own chunk, fetched the first time the
 * picker opens or a ":shortcode" is typed. Everything is native Unicode text, so nothing comes from a CDN.
 */
let cache: Category[] | null = null;
let pending: Promise<Category[]> | null = null;

export function loadEmoji(): Promise<Category[]> {
  if (cache) return Promise.resolve(cache);
  pending ??= import("./emoji-data.json").then((m) => {
    cache = buildCategories(m.default as never);
    return cache;
  });
  return pending;
}

/** The categories once loaded (null before). Pass `enabled: false` to not start the load yet. */
export function useEmoji(enabled = true): Category[] | null {
  const [cats, setCats] = useState<Category[] | null>(cache);
  useEffect(() => {
    if (!enabled || cats) return;
    let live = true;
    void loadEmoji().then((c) => live && setCats(c));
    return () => {
      live = false;
    };
  }, [enabled, cats]);
  return cats;
}

export function browserStore(): Pick<Storage, "getItem" | "setItem"> | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
