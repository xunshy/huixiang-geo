import type { ApiError } from "@/types/geo";

const RAW_API_BASE = (process.env.NEXT_PUBLIC_PAGES_EXPORT === "1"
  ? ""
  : (process.env.NEXT_PUBLIC_API_BASE ?? ""))
  .trim()
  .replace(/\/+$/, "");

export const API_BASE = RAW_API_BASE;
export const IS_API_MODE = RAW_API_BASE.length > 0;

/**
 * Resolve an API endpoint path against NEXT_PUBLIC_API_BASE without duplicating `/api`.
 */
export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (!RAW_API_BASE) {
    return normalizedPath;
  }
  if (RAW_API_BASE.endsWith("/api") && normalizedPath.startsWith("/api/")) {
    return `${RAW_API_BASE}${normalizedPath.slice(4)}`;
  }
  return `${RAW_API_BASE}${normalizedPath}`;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

export async function requestApiJson<T>(
  path: string,
  init?: RequestInit
): Promise<{ data: T; status: number }> {
  const url = apiUrl(path);
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : "Network error";
    throw new ApiRequestError(0, "network_error", detail);
  }

  if (!res.ok) {
    let code = `http_${res.status}`;
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as Partial<ApiError>;
      if (errBody?.error?.code) {
        code = errBody.error.code;
      }
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Non-JSON error body; keep status fallback.
    }
    throw new ApiRequestError(res.status, code, message);
  }

  const data = (await res.json()) as T;
  return { data, status: res.status };
}
