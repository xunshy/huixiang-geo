"use client";

import { FormEvent, useMemo, useState } from "react";
import { useTranslations } from "next-intl";

interface PlatformOption {
  id: string;
  label: string;
  defaultChecked: boolean;
}

interface FormValues {
  site: string;
  industry: string;
  products: string;
  aliases: string;
  competitors: string;
}

export function DetectPreview() {
  const t = useTranslations("detect");

  const defaults = useMemo<FormValues>(
    () => ({
      site: t("defaults.site"),
      industry: t("defaults.industry"),
      products: t("defaults.products"),
      aliases: t("defaults.aliases"),
      competitors: t("defaults.competitors"),
    }),
    [t]
  );

  const platformOptions = t.raw("platforms") as PlatformOption[];

  const [overrides, setOverrides] = useState<Partial<FormValues>>({});
  const values = useMemo<FormValues>(
    () => ({
      site: overrides.site ?? defaults.site,
      industry: overrides.industry ?? defaults.industry,
      products: overrides.products ?? defaults.products,
      aliases: overrides.aliases ?? defaults.aliases,
      competitors: overrides.competitors ?? defaults.competitors,
    }),
    [overrides, defaults]
  );
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(() =>
    platformOptions.filter((p) => p.defaultChecked).map((p) => p.id)
  );
  const [showPreviewCount, setShowPreviewCount] = useState(true);
  const [generated, setGenerated] = useState(false);

  const handleFieldChange = (field: keyof FormValues, value: string) => {
    setShowPreviewCount(false);
    setOverrides((prev) => ({ ...prev, [field]: value }));
  };

  const togglePlatform = (id: string) => {
    setShowPreviewCount(false);
    setSelectedPlatforms((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const stages = useMemo(() => {
    const industry = values.industry.trim() || t("fallback.industry");
    const product = values.products.trim() || industry;
    const brand =
      values.aliases
        .split(/[,，]/)
        .map((s) => s.trim())
        .find(Boolean) || t("fallback.brand");
    const competitor = values.competitors
      .split(/[,，]/)
      .map((s) => s.trim())
      .find(Boolean);

    return [
      {
        key: "discover",
        name: t("stages.discover.name"),
        branded: false,
        questions: [
          t("stages.discover.q1", { industry }),
          t("stages.discover.q2", { industry }),
        ],
      },
      {
        key: "solution",
        name: t("stages.solution.name"),
        branded: false,
        questions: [
          t("stages.solution.q1", { product }),
          t("stages.solution.q2"),
        ],
      },
      {
        key: "compare",
        name: t("stages.compare.name"),
        branded: false,
        questions: [
          t("stages.compare.q1", { product }),
          competitor
            ? t("stages.compare.q2WithComp", { competitor, industry })
            : t("stages.compare.q2NoComp", { industry }),
        ],
      },
      {
        key: "chooseBrand",
        name: t("stages.chooseBrand.name"),
        branded: false,
        questions: [
          t("stages.chooseBrand.q1", { industry }),
          t("stages.chooseBrand.q2", { industry }),
        ],
      },
      {
        key: "brandCheck",
        name: t("stages.brandCheck.name"),
        branded: true,
        questions: [
          t("stages.brandCheck.q1", { brand, product }),
          t("stages.brandCheck.q2", { brand }),
        ],
      },
    ];
  }, [values, t]);

  const previewCount = stages.reduce((acc, s) => acc + s.questions.length, 0);
  const platformCount = selectedPlatforms.length;
  const totalCalls = 24 * platformCount * 3;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setShowPreviewCount(true);
    setGenerated(true);
  };

  return (
    <section id="detect" className="border-b border-rule py-[72px] lg:py-[88px]">
      <div className="wrap">
        <div className="mb-10 grid max-w-[40em] gap-3">
          <h2 className="text-[clamp(25px,3.4vw,31px)] text-ink">
            {t("heading")}
          </h2>
          <p className="max-w-[36em] text-slate">{t("lead")}</p>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          <form onSubmit={handleSubmit} noValidate className="grid min-w-0 gap-4">
            <label className="grid gap-1.5 text-[14px] font-medium text-ink">
              <span>{t("siteLabel")}</span>
              <input
                id="brand-site"
                name="site_url"
                type="url"
                value={values.site}
                onChange={(e) => handleFieldChange("site", e.target.value)}
                placeholder={t("sitePlaceholder")}
                className="w-full rounded-[8px] border border-rule bg-card px-3 py-[11px] font-sans text-[15px] font-normal text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-[14px] font-medium text-ink">
                <span>{t("industryLabel")}</span>
                <input
                  id="brand-industry"
                  name="industry"
                  type="text"
                  value={values.industry}
                  onChange={(e) => handleFieldChange("industry", e.target.value)}
                  className="w-full rounded-[8px] border border-rule bg-card px-3 py-[11px] font-sans text-[15px] font-normal text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
                />
              </label>

              <label className="grid gap-1.5 text-[14px] font-medium text-ink">
                <span>{t("productsLabel")}</span>
                <input
                  id="brand-products"
                  name="products"
                  type="text"
                  value={values.products}
                  onChange={(e) => handleFieldChange("products", e.target.value)}
                  className="w-full rounded-[8px] border border-rule bg-card px-3 py-[11px] font-sans text-[15px] font-normal text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
                />
              </label>
            </div>

            <label className="grid gap-1.5 text-[14px] font-medium text-ink">
              <span>
                {t("aliasesLabel")}{" "}
                <small className="font-normal text-slate">{t("aliasesHint")}</small>
              </span>
              <input
                id="brand-aliases"
                name="aliases"
                type="text"
                value={values.aliases}
                onChange={(e) => handleFieldChange("aliases", e.target.value)}
                className="w-full rounded-[8px] border border-rule bg-card px-3 py-[11px] font-sans text-[15px] font-normal text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
              />
            </label>

            <label className="grid gap-1.5 text-[14px] font-medium text-ink">
              <span>
                {t("competitorsLabel")}{" "}
                <small className="font-normal text-slate">
                  {t("competitorsHint")}
                </small>
              </span>
              <input
                id="brand-competitors"
                name="competitors"
                type="text"
                value={values.competitors}
                onChange={(e) =>
                  handleFieldChange("competitors", e.target.value)
                }
                className="w-full rounded-[8px] border border-rule bg-card px-3 py-[11px] font-sans text-[15px] font-normal text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
              />
            </label>

            <fieldset className="m-0 rounded-[8px] border border-rule px-3.5 py-3">
              <legend className="px-1.5 text-[14px] font-medium text-ink">
                {t("platformsLegend")}
              </legend>
              <div className="flex flex-wrap gap-2">
                {platformOptions.map((pf) => {
                  const checked = selectedPlatforms.includes(pf.id);
                  return (
                    <label
                      key={pf.id}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rule bg-card px-3 py-[5px] text-[14px] font-normal text-ink"
                    >
                      <input
                        type="checkbox"
                        name="platforms"
                        value={pf.id}
                        checked={checked}
                        onChange={() => togglePlatform(pf.id)}
                        className="accent-cite"
                      />
                      <span>{pf.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <p className="num text-[13px] text-slate">
              {showPreviewCount
                ? t("estPreview", { previewCount, platformCount, totalCalls })
                : t("estLive", { platformCount, totalCalls })}
            </p>

            <div>
              <button type="submit" className="btn">
                {t("submitBtn")}
              </button>
            </div>
          </form>

          <div
            className="min-w-0 rounded-[14px] border border-rule bg-card px-[22px] py-5"
            aria-live="polite"
          >
            <h3 className="mb-1 text-[20px] text-ink">
              {t("previewHeading")}
            </h3>
            <p className="mb-3.5 text-[13px] text-slate">
              {generated ? t("hintGenerated") : t("hintInitial")}
            </p>
            <div>
              {stages.map((stage, idx) => (
                <div
                  key={stage.key}
                  className={
                    idx === 0 ? "py-3" : "border-t border-rule py-3"
                  }
                >
                  <h4 className="mb-1.5 flex items-center justify-between gap-2 text-[14px] font-semibold text-ink">
                    <span>{stage.name}</span>
                    <span className="font-normal text-slate">
                      {stage.branded ? t("brandedTag") : t("nonBrandedTag")}
                    </span>
                  </h4>
                  <ul className="m-0 list-disc pl-[1.1em] text-[14.5px] text-ink">
                    {stage.questions.map((q) => (
                      <li key={q} className="my-0.5">
                        {q}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
