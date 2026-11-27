"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ApiRequestError } from "@/lib/api";

interface ApiErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  primaryActionHref?: string;
  primaryActionLabel?: string;
}

export function getErrorGuideKey(
  error: unknown
): "notFound" | "conflict" | "validation" | "provider" | "network" | "generic" {
  if (error instanceof ApiRequestError) {
    if (error.status === 0 || error.code === "network_error") return "network";
    if (error.status === 404) return "notFound";
    if (error.status === 409) return "conflict";
    if (error.status === 422) return "validation";
    if (error.status >= 500 || error.code === "provider_unavailable") {
      return "provider";
    }
  }
  return "generic";
}

export function ApiErrorState({
  error,
  onRetry,
  primaryActionHref = "/detect",
  primaryActionLabel,
}: ApiErrorStateProps) {
  const t = useTranslations("apiError");
  const code = error instanceof ApiRequestError ? error.code : undefined;
  const message =
    error instanceof Error && error.message ? error.message : t("fallbackMessage");
  const guideKey = getErrorGuideKey(error);

  return (
    <div
      role="alert"
      className="mx-auto max-w-[680px] rounded-[14px] border border-absent/45 bg-card p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="rounded-full border border-absent/50 bg-[#FFF8F4] px-2.5 py-0.5 text-[12px] font-semibold text-absent">
          {t("badge")}
        </span>
        {code && (
          <code className="rounded border border-rule bg-paper px-2 py-0.5 font-mono text-[12px] text-slate">
            {code}
          </code>
        )}
      </div>

      <h2 className="mt-3 text-[20px] font-bold text-ink">{message}</h2>
      <p className="mt-2 text-[14.5px] leading-[1.7] text-slate">
        {t(`guides.${guideKey}`)}
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn">
            {t("retryBtn")}
          </button>
        )}
        <Link href={primaryActionHref} className={onRetry ? "btn ghost" : "btn"}>
          {primaryActionLabel ?? t("detectBtn")}
        </Link>
        <Link
          href="/"
          className="px-3 py-2 text-[14px] font-medium text-slate no-underline hover:text-ink"
        >
          {t("homeBtn")}
        </Link>
      </div>
    </div>
  );
}
