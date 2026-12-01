"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useLocaleSwitcher } from "@/components/I18nProvider";

interface AnswerBullet {
  brand: string;
  rest: string;
}

export function Hero() {
  const t = useTranslations("hero");
  const { locale } = useLocaleSwitcher();
  const pagesExport = process.env.NEXT_PUBLIC_PAGES_EXPORT === "1";

  const introText = t("answerIntro");
  const answerItems = t.raw("answerItems") as AnswerBullet[];
  const tailText = t("answerTail");
  const platforms = t.raw("chatPlatforms") as string[];

  const hasPlayedRef = useRef(false);
  const [introChars, setIntroChars] = useState(0);
  const [itemChars, setItemChars] = useState<number[]>(() =>
    answerItems.map(() => 0)
  );
  const [showTail, setShowTail] = useState(false);
  const [highlightCount, setHighlightCount] = useState(0);
  const [showGap, setShowGap] = useState(false);
  const [showVerdict, setShowVerdict] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || hasPlayedRef.current) {
      setIntroChars(introText.length);
      setItemChars(answerItems.map((item) => item.rest.length));
      setShowTail(true);
      setHighlightCount(answerItems.length);
      setShowGap(true);
      setShowVerdict(true);
      hasPlayedRef.current = true;
      return;
    }

    let cancelled = false;
    const timers: Array<ReturnType<typeof setTimeout>> = [];

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = setTimeout(resolve, ms);
        timers.push(id);
      });

    async function runAnimation() {
      setIntroChars(0);
      setItemChars(answerItems.map(() => 0));
      setShowTail(false);
      setHighlightCount(0);
      setShowGap(false);
      setShowVerdict(false);

      for (let i = 1; i <= introText.length; i++) {
        if (cancelled) return;
        setIntroChars(i);
        await wait(24);
      }

      for (let idx = 0; idx < answerItems.length; idx++) {
        const len = answerItems[idx].rest.length;
        for (let c = 1; c <= len; c++) {
          if (cancelled) return;
          setItemChars((prev) => {
            const next = [...prev];
            next[idx] = c;
            return next;
          });
          await wait(18);
        }
      }

      if (cancelled) return;
      setShowTail(true);
      await wait(350);

      for (let idx = 1; idx <= answerItems.length; idx++) {
        if (cancelled) return;
        setHighlightCount(idx);
        await wait(320);
      }

      await wait(650);
      if (cancelled) return;
      setShowGap(true);
      setShowVerdict(true);
      hasPlayedRef.current = true;
    }

    void runAnimation();

    return () => {
      cancelled = true;
      timers.forEach((id) => clearTimeout(id));
    };
    // Re-run only when locale changes; if already played, immediately shows target language final state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const visibleItemsCount = itemChars.filter(
    (count, idx) => count > 0 || (idx === 0 && introChars === introText.length)
  ).length;

  return (
    <section className="border-b border-rule py-[56px] pb-[72px] lg:py-[72px] lg:pb-[96px]">
      <div className="wrap grid grid-cols-1 items-center gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
        <div className="grid min-w-0 gap-[22px]">
          <h1 className="text-[clamp(31px,5vw,49px)] tracking-[-0.01em] text-ink">
            {t("titleLine1")}
            <br />
            {t("titleLine2")}
          </h1>
          <p className="max-w-[36em] text-slate">{t("lead")}</p>
          <div className="flex flex-wrap gap-3">
            <Link className="btn" href={pagesExport ? "/detect" : "#detect"}>
              {t("ctaPrimary")}
            </Link>
            <Link className="btn ghost" href={pagesExport ? "/report" : "#report"}>
              {t("ctaSecondary")}
            </Link>
          </div>
          <p className="text-[14px] text-slate">{t("proof")}</p>
        </div>

        <figure
          aria-label={t("chatAriaLabel")}
          className="m-0 min-w-0 overflow-hidden rounded-[14px] border border-rule bg-card shadow-[0_1px_0_#D7DBE2,0_24px_48px_-28px_rgba(22,33,58,0.35)]"
        >
          <div className="flex flex-wrap items-center gap-2 border-b border-rule px-4 py-3 text-[13px] text-slate">
            <span>{t("chatMeta")}</span>
            <div className="ml-auto flex flex-wrap gap-1.5">
              {platforms.map((pf, idx) => (
                <span
                  key={pf}
                  className={
                    idx === 0
                      ? "rounded-full border border-ink px-[9px] py-[2px] text-ink"
                      : "rounded-full border border-rule px-[9px] py-[2px]"
                  }
                >
                  {pf}
                </span>
              ))}
            </div>
          </div>

          <div className="flex gap-3 px-5 pb-1.5 pt-[18px]">
            <span
              aria-hidden="true"
              className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[#E6E9EE] text-[12px] text-slate"
            >
              {t("userBadge")}
            </span>
            <p className="font-medium text-ink">{t("userQuestion")}</p>
          </div>

          <div
            className="min-h-[250px] px-5 pb-5 pt-2.5 text-[15px] sm:pl-[60px]"
            aria-live="polite"
          >
            <p>{introText.slice(0, introChars)}</p>
            <ol className="my-2 list-decimal pl-[1.2em]">
              {answerItems.map((item, idx) => {
                const chars = itemChars[idx] ?? 0;
                const shouldRender = idx < visibleItemsCount || showGap;
                if (!shouldRender) return null;
                return (
                  <li key={item.brand} className="my-1">
                    <span
                      className={`hl ${idx < highlightCount ? "show" : ""}`}
                    >
                      {item.brand}
                    </span>
                    {item.rest.slice(0, chars)}
                  </li>
                );
              })}
              {showGap && (
                <li className="my-1">
                  <span className="inline-block min-w-[7em] rounded-[6px] border-[1.5px] border-dashed border-absent px-2 text-[13px] text-absent">
                    {t("answerGap")}
                  </span>
                </li>
              )}
            </ol>
            <p className={`reveal ${showTail ? "show" : ""}`}>
              {showTail ? tailText : ""}
            </p>
          </div>

          <div
            className={`reveal flex flex-wrap gap-x-4 gap-y-2 border-t border-rule bg-verdict px-5 py-3 text-[13px] text-slate ${
              showVerdict ? "show" : ""
            }`}
          >
            <span>
              {t("verdictCompLabel")}{" "}
              <b className="num text-ink">{t("verdictCompCount")}</b>
            </span>
            <span>
              {t("verdictSourceLabel")}{" "}
              <b className="text-ink">{t("verdictSourceText")}</b>
            </span>
            <span className="text-absent">{t("verdictBrandText")}</span>
          </div>
        </figure>
      </div>
    </section>
  );
}
