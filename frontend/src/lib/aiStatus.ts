import { ApiRequestError, IS_API_MODE } from "@/lib/api";

const PAGES_EXPORT = process.env.NEXT_PUBLIC_PAGES_EXPORT === "1";
const FORCED = process.env.NEXT_PUBLIC_AI_MAINTENANCE === "1";

/**
 * True when the live AI pipeline must not be offered to visitors:
 * - the static GitHub Pages build has no backend (and must never hold API keys), or
 * - an operator forces it with NEXT_PUBLIC_AI_MAINTENANCE=1.
 */
export const AI_MAINTENANCE = FORCED || (PAGES_EXPORT && !IS_API_MODE);

/** Backend signals that the AI provider is not configured / paused / over budget. */
const MAINTENANCE_CODES = new Set([
  "ai_maintenance",
  "provider_not_configured",
  "budget_exceeded",
]);

export function isMaintenanceError(err: unknown): boolean {
  if (!(err instanceof ApiRequestError)) return false;
  return err.status === 503 || MAINTENANCE_CODES.has(err.code);
}
