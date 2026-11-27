import zhBase from "../../messages/zh.json";
import enBase from "../../messages/en.json";
// Per-page namespaces live in their own files so parallel page work never edits the same JSON.
import zhDetectPage from "../../messages/pages/detect.zh.json";
import enDetectPage from "../../messages/pages/detect.en.json";
import zhReportPage from "../../messages/pages/report.zh.json";
import enReportPage from "../../messages/pages/report.en.json";
import zhPlanPage from "../../messages/pages/plan.zh.json";
import enPlanPage from "../../messages/pages/plan.en.json";

const zh = { ...zhBase, detectPage: zhDetectPage, reportPage: zhReportPage, planPage: zhPlanPage };
const en = { ...enBase, detectPage: enDetectPage, reportPage: enReportPage, planPage: enPlanPage };

export const LOCALES = ["zh", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "zh";
export const LOCALE_COOKIE = "NEXT_LOCALE";

export type Messages = typeof zh;

export const messagesMap: Record<Locale, Messages> = {
  zh,
  en,
};

export function normalizeLocale(value: string | undefined | null): Locale {
  return value === "en" ? "en" : "zh";
}
