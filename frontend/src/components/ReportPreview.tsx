"use client";

import { useTranslations } from "next-intl";

interface KpiItem {
  label: string;
  value: string;
  detail: string;
  primary: boolean;
}

interface MatrixRow {
  platform: string;
  values: number[];
}

interface SourceBar {
  domain: string;
  share: number;
  own: boolean;
}

type AnswerSegment =
  | { type: "text"; value: string }
  | { type: "comp"; value: string }
  | { type: "brand"; value: string }
  | { type: "cite"; value: string; num: string };

interface AnswerItem {
  id: string;
  defaultOpen: boolean;
  question: string;
  platform: string;
  statusText: string;
  statusTone: "y" | "n";
  citedOwnText: string;
  segments: AnswerSegment[];
  metaLabelPrefix: string;
  citations: Array<{ domain: string; num: string }>;
  metaMiddle: string;
  accuracyIssue: string;
  metaNormal: string;
}

function getMatrixColor(v: number): string {
  if (v === 0) return "#F1F2F4";
  if (v < 15) return "#FFF4B0";
  if (v < 35) return "#FFE45C";
  return "#F2C800";
}

export function ReportPreview() {
  const t = useTranslations("report");
  const kpis = t.raw("kpis") as KpiItem[];
  const matrixStages = t.raw("matrixStages") as string[];
  const matrixRows = t.raw("matrixRows") as MatrixRow[];
  const sources = t.raw("sources") as SourceBar[];
  const answers = t.raw("answers") as AnswerItem[];
  const maxShare = Math.max(...sources.map((s) => s.share), 1);

  return (
    <section id="report" className="border-b border-rule py-[72px] lg:py-[88px]">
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

        {/* 5 KPI cells */}
        <div className="grid grid-cols-2 overflow-hidden rounded-[14px] border border-rule bg-card lg:grid-cols-[1.2fr_repeat(4,1fr)]">
          {kpis.map((kpi, idx) => (
            <div
              key={kpi.label}
              className={
                kpi.primary
                  ? "col-span-2 bg-ink px-[22px] py-5 text-white lg:col-span-1"
                  : `border-t border-rule px-[22px] py-5 lg:border-l lg:border-t-0 ${
                      idx % 2 === 0 ? "border-l lg:border-l" : ""
                    }`
              }
            >
              <div
                className={`text-[13px] ${
                  kpi.primary ? "text-[#B7C0D3]" : "text-slate"
                }`}
              >
                {kpi.label}
              </div>
              <div
                className={
                  kpi.primary
                    ? "num font-serif text-[49px] font-bold leading-[1.2]"
                    : "num font-sans text-[31px] font-bold leading-[1.2] text-ink"
                }
              >
                {kpi.value}
              </div>
              <div
                className={`mt-1 text-[12px] ${
                  kpi.primary ? "text-[#B7C0D3]" : "text-slate"
                }`}
              >
                {kpi.detail}
              </div>
            </div>
          ))}
        </div>

        {/* Heatmap matrix & citation bars */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="min-w-0 rounded-[14px] border border-rule bg-card px-[22px] py-5">
            <h3 className="mb-1 text-[17px] text-ink">{t("matrixTitle")}</h3>
            <p className="mb-3.5 text-[13px] text-slate">{t("matrixHint")}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] border-separate border-spacing-[3px] text-[13px]">
                <caption className="sr-only">{t("matrixCaption")}</caption>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="px-1.5 py-1 text-left font-medium text-slate"
                    >
                      {t("matrixPlatformHeader")}
                    </th>
                    {matrixStages.map((stage) => (
                      <th
                        key={stage}
                        scope="col"
                        className="px-1.5 py-1 text-left font-medium text-slate"
                      >
                        {stage}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrixRows.map((row) => (
                    <tr key={row.platform}>
                      <th
                        scope="row"
                        className="px-1.5 py-1 text-left font-medium text-slate"
                      >
                        {row.platform}
                      </th>
                      {row.values.map((val, colIdx) => (
                        <td
                          key={`${row.platform}-${colIdx}`}
                          style={{ backgroundColor: getMatrixColor(val) }}
                          title={`${row.platform} · ${matrixStages[colIdx]} · ${val}%`}
                          className="num rounded-[6px] px-1 py-2.5 text-center font-medium text-ink"
                        >
                          {val}%
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-2.5 flex items-center gap-1.5 text-[12px] text-slate">
              <span>{t("legendLow")}</span>
              <i
                aria-hidden="true"
                className="inline-block h-2.5 w-[22px] rounded-[3px] bg-[#F1F2F4]"
              />
              <i
                aria-hidden="true"
                className="inline-block h-2.5 w-[22px] rounded-[3px] bg-[#FFF4B0]"
              />
              <i
                aria-hidden="true"
                className="inline-block h-2.5 w-[22px] rounded-[3px] bg-[#FFE45C]"
              />
              <i
                aria-hidden="true"
                className="inline-block h-2.5 w-[22px] rounded-[3px] bg-[#F2C800]"
              />
              <span>{t("legendHigh")}</span>
            </div>
          </div>

          <div className="min-w-0 rounded-[14px] border border-rule bg-card px-[22px] py-5">
            <h3 className="mb-1 text-[17px] text-ink">{t("sourcesTitle")}</h3>
            <p className="mb-3.5 text-[13px] text-slate">{t("sourcesHint")}</p>
            <div className="grid gap-2.5 text-[14px]">
              {sources.map((item) => (
                <div
                  key={item.domain}
                  className="grid grid-cols-[minmax(0,9.5em)_1fr_2.8em] items-center gap-2.5 sm:grid-cols-[minmax(0,10.5em)_1fr_3em]"
                >
                  <span className="break-words text-ink">
                    {item.domain}
                  </span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-[#EEF0F3]">
                    <i
                      aria-hidden="true"
                      style={{ width: `${(item.share / maxShare) * 100}%` }}
                      className={
                        item.own
                          ? "block h-full rounded-full bg-marker shadow-[inset_0_0_0_1px_#d9bd2a]"
                          : "block h-full rounded-full bg-cite"
                      }
                    />
                  </span>
                  <span className="num text-right text-slate">
                    {item.share}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Expandable answer details */}
        <div className="mt-6 rounded-[14px] border border-rule bg-card px-[22px] py-5">
          <h3 className="mb-1 text-[17px] text-ink">{t("answersTitle")}</h3>
          <p className="mb-3.5 text-[13px] text-slate">
            {t("answersHintPrefix")}
            <mark>{t("answersHintMark")}</mark>
            {t("answersHintMiddle")}
            <span className="ct">{t("answersHintCite")}</span>
            {t("answersHintSuffix")}
          </p>

          <div>
            {answers.map((ans) => (
              <details
                key={ans.id}
                open={ans.defaultOpen}
                className="ans border-t border-rule"
              >
                <summary className="grid cursor-pointer grid-cols-1 items-center gap-2 px-1 py-3.5 sm:grid-cols-[1fr_auto] sm:gap-3">
                  <span className="font-medium text-ink">{ans.question}</span>
                  <span className="flex flex-wrap justify-start gap-1.5 sm:justify-end">
                    <span className="whitespace-nowrap rounded-full border border-rule px-[9px] py-[1px] text-[12px] text-ink">
                      {ans.platform}
                    </span>
                    <span
                      className={
                        ans.statusTone === "y"
                          ? "whitespace-nowrap rounded-full border border-[#e6cb3a] bg-marker px-[9px] py-[1px] text-[12px] text-ink"
                          : "whitespace-nowrap rounded-full border border-[#f0c7b3] px-[9px] py-[1px] text-[12px] text-absent"
                      }
                    >
                      {ans.statusText}
                    </span>
                    {ans.citedOwnText && (
                      <span className="whitespace-nowrap rounded-full border border-[#a9d6cf] px-[9px] py-[1px] text-[12px] text-cite">
                        {ans.citedOwnText}
                      </span>
                    )}
                  </span>
                </summary>
                <div className="grid max-w-[44em] gap-2 px-1 pb-[18px] text-[14.5px] text-[#2b3550]">
                  <p>
                    {ans.segments.map((seg, i) => {
                      if (seg.type === "brand") {
                        return <mark key={i}>{seg.value}</mark>;
                      }
                      if (seg.type === "comp") {
                        return (
                          <span key={i} className="mk">
                            {seg.value}
                          </span>
                        );
                      }
                      if (seg.type === "cite") {
                        return (
                          <span key={i}>
                            <span className="ct">{seg.value}</span>
                            <sup className="c">{seg.num}</sup>
                          </span>
                        );
                      }
                      return <span key={i}>{seg.value}</span>;
                    })}
                  </p>
                  <p className="text-[12.5px] text-slate">
                    {ans.metaLabelPrefix}
                    {ans.citations.map((cit, i) => (
                      <span key={cit.domain}>
                        {i > 0 ? " " : ""}
                        <span className="ct">{cit.domain}</span>
                        <sup className="c">{cit.num}</sup>
                      </span>
                    ))}
                    {ans.metaMiddle}
                    {ans.accuracyIssue && (
                      <span className="text-absent">{ans.accuracyIssue}</span>
                    )}
                    {ans.metaNormal}
                  </p>
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
