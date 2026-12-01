"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

function StatusDot() {
  return (
    <span className="relative inline-flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
      <span className="maint-ping absolute inline-flex h-full w-full rounded-full bg-absent/60" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-absent" />
    </span>
  );
}

/** Inline banner shown at the top of the detect flow while AI is unavailable. */
export function MaintenanceBanner() {
  const t = useTranslations("detectPage.maintenance");
  return (
    <div
      role="status"
      className="maint-banner mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-absent/40 bg-[#FFF8F4] px-4 py-3 text-[14px]"
    >
      <StatusDot />
      <span className="font-semibold text-absent">{t("bannerTitle")}</span>
      <span className="min-w-0 flex-1 text-slate">{t("bannerBody")}</span>
      <Link href="/report" className="text-[13.5px] font-medium text-cite no-underline hover:underline">
        {t("sampleLink")} →
      </Link>
    </div>
  );
}

interface MaintenanceDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Modal shown when a visitor tries to start an AI step that is under maintenance. */
export function MaintenanceDialog({ open, onClose }: MaintenanceDialogProps) {
  const t = useTranslations("detectPage.maintenance");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="maint-overlay fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="maint-title"
        className="maint-dialog w-full max-w-[440px] rounded-[14px] border border-rule bg-card p-6 shadow-[var(--shadow-chat)] sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5">
          <StatusDot />
          <span className="rounded-full border border-absent/50 bg-[#FFF8F4] px-2.5 py-0.5 text-[12px] font-semibold text-absent">
            {t("badge")}
          </span>
        </div>
        <h2 id="maint-title" className="mt-4 text-[21px] text-ink">
          {t("dialogTitle")}
        </h2>
        <p className="mt-2 text-[14.5px] leading-[1.75] text-slate">{t("dialogBody")}</p>
        <ul className="mt-3 grid gap-1.5 text-[13.5px] text-slate">
          <li>· {t("dialogPoint1")}</li>
          <li>· {t("dialogPoint2")}</li>
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/report" className="btn">
            {t("sampleBtn")}
          </Link>
          <Link href="/plan" className="btn ghost">
            {t("planBtn")}
          </Link>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="tap ml-auto rounded-[8px] px-3 py-2 text-[14px] font-medium text-slate hover:text-ink"
          >
            {t("closeBtn")}
          </button>
        </div>
      </div>
    </div>
  );
}
