import type { Question } from "@/types/geo";

export interface CachedRunContext {
  projectId: string;
  brandName: string;
  siteUrl: string;
  siteDomain: string;
  industry: string;
  aliases: string[];
  competitors: string[];
  questions: Question[];
}

const KEY_PREFIX = "geo:run:";

export function saveRunContext(runId: string, ctx: CachedRunContext): void {
  if (typeof window === "undefined" || !runId) return;
  try {
    window.sessionStorage.setItem(`${KEY_PREFIX}${runId}`, JSON.stringify(ctx));
  } catch {
    // Ignore storage quota or privacy-mode failures.
  }
}

export function loadRunContext(runId: string): CachedRunContext | null {
  if (typeof window === "undefined" || !runId) return null;
  try {
    const raw = window.sessionStorage.getItem(`${KEY_PREFIX}${runId}`);
    if (!raw) return null;
    return JSON.parse(raw) as CachedRunContext;
  } catch {
    return null;
  }
}
