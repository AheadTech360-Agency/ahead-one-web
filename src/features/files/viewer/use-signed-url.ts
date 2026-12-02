"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchDownloadUrl } from "../api";

/**
 * A signed URL for viewing a file. It lives 60 s on the server, so it is kept 45 s and a stale one is
 * replaced when the viewer asks again. Opening a file restarts its retention clock, which is why
 * nothing asks until a viewer actually mounts.
 */
export function useSignedUrl(id: string, enabled = true) {
  return useQuery({
    queryKey: ["viewer-url", id],
    queryFn: ({ signal }) => fetchDownloadUrl(id, false, signal),
    enabled,
    staleTime: 45_000,
    gcTime: 90_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

/** Whether the user asked the system to cut back on motion. Read at the moment of use, never cached. */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}
