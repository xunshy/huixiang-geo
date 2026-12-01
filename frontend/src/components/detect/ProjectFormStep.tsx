"use client";

import { FormEvent, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { ProjectFormDraft } from "@/types/detect";

interface ProjectFormStepProps {
  draft: ProjectFormDraft;
  loading: boolean;
  onChange: (next: ProjectFormDraft) => void;
  onFillSample: () => void;
  onClear: () => void;
  onSubmit: (draft: ProjectFormDraft) => void;
}

type FieldErrorKey = "site_url" | "industry" | "productsText" | "aliasesText";

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function splitCommaList(raw: string): string[] {
  return raw
    .split(/[,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function ProjectFormStep({
  draft,
  loading,
  onChange,
  onFillSample,
  onClear,
  onSubmit,
}: ProjectFormStepProps) {
  const t = useTranslations("detectPage.projectStep");
  const [errors, setErrors] = useState<Partial<Record<FieldErrorKey, string>>>(
    {}
  );

  const siteRef = useRef<HTMLInputElement>(null);
  const industryRef = useRef<HTMLInputElement>(null);
  const productsRef = useRef<HTMLInputElement>(null);
  const aliasesRef = useRef<HTMLInputElement>(null);

  const updateField = <K extends keyof ProjectFormDraft>(
    key: K,
    value: ProjectFormDraft[K]
  ) => {
    if (key in errors) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key as FieldErrorKey];
        return next;
      });
    }
    onChange({ ...draft, [key]: value });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Partial<Record<FieldErrorKey, string>> = {};

    const siteTrimmed = draft.site_url.trim();
    if (!siteTrimmed) {
      nextErrors.site_url = t("errors.siteRequired");
    } else if (!isValidHttpUrl(siteTrimmed)) {
      nextErrors.site_url = t("errors.siteInvalid");
    }

    if (!draft.industry.trim()) {
      nextErrors.industry = t("errors.industryRequired");
    }

    if (splitCommaList(draft.productsText).length === 0) {
      nextErrors.productsText = t("errors.productsRequired");
    }

    if (splitCommaList(draft.aliasesText).length === 0) {
      nextErrors.aliasesText = t("errors.aliasesRequired");
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (nextErrors.site_url) siteRef.current?.focus();
      else if (nextErrors.industry) industryRef.current?.focus();
      else if (nextErrors.productsText) productsRef.current?.focus();
      else if (nextErrors.aliasesText) aliasesRef.current?.focus();
      return;
    }

    onSubmit(draft);
  };

  const inputClass =
    "w-full rounded-[8px] border border-rule bg-card px-3 py-[11px] font-sans text-[15px] font-normal text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]";

  return (
    <section
      aria-labelledby="project-step-heading"
      className="rounded-[14px] border border-rule bg-card p-5 sm:p-7"
    >
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
        <div className="max-w-[38em]">
          <h2
            id="project-step-heading"
            className="text-[22px] text-ink sm:text-[25px]"
          >
            {t("heading")}
          </h2>
          <p className="mt-1.5 text-[15px] text-slate">{t("lead")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setErrors({});
              onFillSample();
            }}
            className="rounded-[8px] border border-rule bg-paper px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:border-cite hover:text-cite"
          >
            {t("fillSample")}
          </button>
          <button
            type="button"
            onClick={() => {
              setErrors({});
              onClear();
            }}
            className="rounded-[8px] border border-rule bg-card px-3 py-1.5 text-[13px] font-medium text-slate transition-colors hover:text-ink"
          >
            {t("clearForm")}
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="grid gap-5">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <label className="grid gap-1.5 text-[14px] font-medium text-ink">
            <span>
              {t("siteLabel")}{" "}
              <small className="font-normal text-slate">{t("siteHint")}</small>
            </span>
            <input
              ref={siteRef}
              id="detect-site-url"
              name="site_url"
              type="url"
              value={draft.site_url}
              onChange={(e) => updateField("site_url", e.target.value)}
              placeholder={t("sitePlaceholder")}
              aria-invalid={Boolean(errors.site_url)}
              className={inputClass}
            />
            {errors.site_url && (
              <span className="text-[13px] font-normal text-absent">
                {errors.site_url}
              </span>
            )}
          </label>

          <label className="grid gap-1.5 text-[14px] font-medium text-ink">
            <span>{t("industryLabel")}</span>
            <input
              ref={industryRef}
              id="detect-industry"
              name="industry"
              type="text"
              value={draft.industry}
              onChange={(e) => updateField("industry", e.target.value)}
              placeholder={t("industryPlaceholder")}
              aria-invalid={Boolean(errors.industry)}
              className={inputClass}
            />
            {errors.industry && (
              <span className="text-[13px] font-normal text-absent">
                {errors.industry}
              </span>
            )}
          </label>
        </div>

        <label className="grid gap-1.5 text-[14px] font-medium text-ink">
          <span>
            {t("productsLabel")}{" "}
            <small className="font-normal text-slate">
              {t("productsHint")}
            </small>
          </span>
          <input
            ref={productsRef}
            id="detect-products"
            name="products"
            type="text"
            value={draft.productsText}
            onChange={(e) => updateField("productsText", e.target.value)}
            placeholder={t("productsPlaceholder")}
            aria-invalid={Boolean(errors.productsText)}
            className={inputClass}
          />
          {errors.productsText && (
            <span className="text-[13px] font-normal text-absent">
              {errors.productsText}
            </span>
          )}
        </label>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <label className="grid gap-1.5 text-[14px] font-medium text-ink">
            <span>
              {t("aliasesLabel")}{" "}
              <small className="font-normal text-slate">
                {t("aliasesHint")}
              </small>
            </span>
            <input
              ref={aliasesRef}
              id="detect-aliases"
              name="aliases"
              type="text"
              value={draft.aliasesText}
              onChange={(e) => updateField("aliasesText", e.target.value)}
              placeholder={t("aliasesPlaceholder")}
              aria-invalid={Boolean(errors.aliasesText)}
              className={inputClass}
            />
            {errors.aliasesText && (
              <span className="text-[13px] font-normal text-absent">
                {errors.aliasesText}
              </span>
            )}
          </label>

          <label className="grid gap-1.5 text-[14px] font-medium text-ink">
            <span>
              {t("competitorsLabel")}{" "}
              <small className="font-normal text-slate">
                {t("competitorsHint")}
              </small>
            </span>
            <input
              id="detect-competitors"
              name="competitors"
              type="text"
              value={draft.competitorsText}
              onChange={(e) => updateField("competitorsText", e.target.value)}
              placeholder={t("competitorsPlaceholder")}
              className={inputClass}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <label className="grid gap-1.5 text-[14px] font-medium text-ink">
            <span>{t("localeLabel")}</span>
            <select
              id="detect-project-locale"
              name="locale"
              value={draft.locale}
              onChange={(e) =>
                updateField("locale", e.target.value as "zh-CN" | "en-US")
              }
              className={inputClass}
            >
              <option value="zh-CN">{t("localeZh")}</option>
              <option value="en-US">{t("localeEn")}</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-rule pt-5">
          <button type="submit" disabled={loading} aria-busy={loading} className="btn">
            {loading ? t("submitting") : t("submit")}
          </button>
        </div>
      </form>
    </section>
  );
}
