"use client";

import { useTranslations } from "next-intl";

interface ServiceStep {
  title: string;
  desc: string;
}

interface ServicePlan {
  name: string;
  price: string;
  priceNote: string;
  featured: boolean;
  features: string[];
  cta: string;
}

export function ServicePlans() {
  const t = useTranslations("service");
  const steps = t.raw("steps") as ServiceStep[];
  const plans = t.raw("plans") as ServicePlan[];

  return (
    <section
      id="service"
      className="border-b border-rule py-[72px] lg:py-[88px]"
    >
      <div className="wrap">
        <div className="mb-10 grid max-w-[40em] gap-3">
          <h2 className="text-[clamp(25px,3.4vw,31px)] text-ink">
            {t("heading")}
          </h2>
          <p className="max-w-[36em] text-slate">{t("lead")}</p>
        </div>

        <ol className="steps grid grid-cols-1 gap-7 sm:grid-cols-2 md:grid-cols-4 md:gap-0">
          {steps.map((step) => (
            <li key={step.title} className="md:pr-5">
              <b className="mb-1 block text-ink">{step.title}</b>
              <p className="text-[14px] text-slate">{step.desc}</p>
            </li>
          ))}
        </ol>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col gap-3.5 rounded-[14px] bg-card p-6 ${
                plan.featured
                  ? "border-2 border-ink"
                  : "border border-rule"
              }`}
            >
              <h3 className="text-[20px] text-ink">{plan.name}</h3>
              <div className="text-[25px] font-bold text-ink">
                {plan.price}{" "}
                {plan.priceNote && (
                  <small className="text-[14px] font-normal text-slate">
                    {plan.priceNote}
                  </small>
                )}
              </div>
              <ul className="m-0 list-disc pl-[1.1em] text-[14.5px] text-ink">
                {plan.features.map((feat) => (
                  <li key={feat} className="my-1">
                    {feat}
                  </li>
                ))}
              </ul>
              <a
                href="#detect"
                className={`${plan.featured ? "btn" : "btn ghost"} mt-auto w-full`}
              >
                {plan.cta}
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
