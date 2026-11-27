"use client";

import { useTranslations } from "next-intl";

interface GapItem {
  priority: string;
  tier: "p1" | "p2" | "p3";
  title: string;
  impact: string;
}

interface ActionItem {
  action: string;
  reason: string;
}

interface RetestTarget {
  label: string;
  from: string;
  to: string;
}

export function PlanPreview() {
  const t = useTranslations("plan");
  const gaps = t.raw("gaps") as GapItem[];
  const onsiteItems = t.raw("onsiteItems") as ActionItem[];
  const offsiteItems = t.raw("offsiteItems") as ActionItem[];
  const correctionsItems = t.raw("correctionsItems") as string[];
  const retestTargets = t.raw("retestTargets") as RetestTarget[];

  const getTierClass = (tier: GapItem["tier"]) => {
    if (tier === "p1") return "bg-ink text-white";
    if (tier === "p2") return "bg-[#E2E6EE] text-ink";
    return "border border-rule text-slate";
  };

  return (
    <section id="plan" className="border-b border-rule py-[72px] lg:py-[88px]">
      <div className="wrap">
        <div className="mb-10 grid max-w-[40em] gap-3">
          <h2 className="text-[clamp(25px,3.4vw,31px)] text-ink">
            <span>{t("heading")}</span>
            <span className="ml-2.5 inline-block rounded-full border border-absent px-[9px] py-[1px] align-middle font-sans text-[12px] font-medium text-absent">
              {t("sampleBadge")}
            </span>
          </h2>
          <p className="max-w-[36em] text-slate">{t("lead")}</p>
        </div>

        {/* Priority gaps */}
        <div className="grid overflow-hidden rounded-[14px] border border-rule bg-card">
          {gaps.map((gap, idx) => (
            <div
              key={gap.title}
              className={`grid grid-cols-1 items-center gap-3 px-5 py-3.5 text-[15px] sm:grid-cols-[5.5em_1fr_auto] sm:gap-4 ${
                idx === 0 ? "" : "border-t border-rule"
              }`}
            >
              <span
                className={`w-fit rounded-full px-2.5 py-[2px] text-center text-[12px] font-bold sm:w-auto ${getTierClass(
                  gap.tier
                )}`}
              >
                {gap.priority}
              </span>
              <span className="text-ink">{gap.title}</span>
              <small className="text-[13px] text-slate">{gap.impact}</small>
            </div>
          ))}
        </div>

        {/* 3 columns: On-site / Off-site / Corrections */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-[14px] border border-rule bg-card px-[22px] py-5">
            <h3 className="mb-1 text-[17px] text-ink">{t("onsiteTitle")}</h3>
            <ul className="mt-2 list-disc pl-[1.1em] text-[14.5px] text-ink">
              {onsiteItems.map((item) => (
                <li key={item.action} className="my-1.5">
                  {item.action}
                  {item.reason && (
                    <span className="block text-[12.5px] text-slate">
                      {item.reason}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[14px] border border-rule bg-card px-[22px] py-5">
            <h3 className="mb-1 text-[17px] text-ink">{t("offsiteTitle")}</h3>
            <ul className="mt-2 list-disc pl-[1.1em] text-[14.5px] text-ink">
              {offsiteItems.map((item) => (
                <li key={item.action} className="my-1.5">
                  {item.action}
                  {item.reason && (
                    <span className="block text-[12.5px] text-slate">
                      {item.reason}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[14px] border border-rule bg-card px-[22px] py-5">
            <h3 className="mb-1 text-[17px] text-ink">
              {t("correctionsTitle")}
            </h3>
            <ul className="mt-2 list-disc pl-[1.1em] text-[14.5px] text-ink">
              {correctionsItems.map((item) => (
                <li key={item} className="my-1.5">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Retest targets */}
        <div className="mt-6 grid grid-cols-1 overflow-hidden rounded-[14px] border border-rule bg-card sm:grid-cols-3">
          {retestTargets.map((item, idx) => (
            <div
              key={item.label}
              className={`px-[22px] py-[18px] ${
                idx === 0
                  ? ""
                  : "border-t border-rule sm:border-l sm:border-t-0"
              }`}
            >
              <div className="text-[13px] text-slate">{item.label}</div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="num text-[14px] text-slate line-through">
                  {item.from}
                </span>
                <span className="num text-[25px] font-bold text-ink">
                  {item.to}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
