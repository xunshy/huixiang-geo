"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { BookingTierId, PlanResponse } from "@/types/plan";

interface ServiceStep {
  title: string;
  desc: string;
}

interface ServiceTier {
  id: BookingTierId;
  name: string;
  price: string;
  priceNote: string;
  featured: boolean;
  features: string[];
  cta: string;
}

interface PlanServiceSectionProps {
  plan: PlanResponse;
  onSelectTier: (tier: BookingTierId) => void;
}

export function PlanServiceSection({
  plan,
  onSelectTier,
}: PlanServiceSectionProps) {
  const t = useTranslations("planPage");
  const steps = t.raw("service.steps") as ServiceStep[];
  const tiers = t.raw("service.tiers") as ServiceTier[];

  const totalActions =
    plan.onsite.length + plan.offsite.length + plan.corrections.length;

  return (
    <section
      id="service"
      className="border-b border-rule py-[72px] lg:py-[88px]"
    >
      <div className="wrap">
        <div className="mb-8 grid max-w-[40em] gap-3">
          <h2 className="text-[clamp(25px,3.4vw,31px)] text-ink">
            {t("service.heading")}
          </h2>
          <p className="max-w-[36em] text-slate">{t("service.lead")}</p>
        </div>

        {/* Personalized service banner tied to this brand's data */}
        <div className="mb-10 rounded-[14px] border border-rule bg-verdict p-5 sm:p-6">
          <div className="font-serif text-[17px] font-bold text-ink">
            {t("service.customCalloutTitle", {
              brand: plan.brand_name,
              answers: plan.summary_basis.answers,
            })}
          </div>
          <p className="mt-1.5 max-w-[44em] text-[14px] leading-[1.7] text-slate">
            {t("service.customCalloutBody", {
              gaps: plan.gaps.length,
              actions: totalActions,
            })}
          </p>
        </div>

        {/* 4-step workflow reusing prototype .steps counter style */}
        <ol className="steps grid grid-cols-1 gap-7 sm:grid-cols-2 md:grid-cols-4 md:gap-0">
          {steps.map((step) => (
            <li key={step.title} className="md:pr-5">
              <b className="mb-1 block text-ink">{step.title}</b>
              <p className="text-[14px] text-slate">{step.desc}</p>
            </li>
          ))}
        </ol>

        {/* 3 service tiers */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {tiers.map((tier) => (
            <div
              key={tier.id}
              className={`flex flex-col gap-3.5 rounded-[14px] bg-card p-6 ${
                tier.featured ? "border-2 border-ink" : "border border-rule"
              }`}
            >
              <h3 className="text-[20px] text-ink">{tier.name}</h3>
              <div className="text-[25px] font-bold text-ink">
                {tier.price}{" "}
                {tier.priceNote && (
                  <small className="text-[14px] font-normal text-slate">
                    {tier.priceNote}
                  </small>
                )}
              </div>
              <ul className="m-0 list-disc pl-[1.1em] text-[14.5px] text-ink">
                {tier.features.map((feat) => (
                  <li key={feat} className="my-1">
                    {feat}
                  </li>
                ))}
              </ul>

              {tier.id === "diagnostic" ? (
                <Link href="/detect" className="btn ghost mt-auto w-full">
                  {tier.cta}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectTier(tier.id)}
                  className={`${tier.featured ? "btn" : "btn ghost"} mt-auto w-full`}
                >
                  {tier.cta}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
