import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  messagesMap,
  normalizeLocale,
} from "@/i18n/config";
import { PlanFromQuery } from "./PlanFromQuery";

export async function generateMetadata(): Promise<Metadata> {
  const locale = process.env.NEXT_PUBLIC_PAGES_EXPORT === "1"
    ? DEFAULT_LOCALE
    : normalizeLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const meta = messagesMap[locale].planPage.meta;
  return {
    title: meta.title,
    description: meta.description,
  };
}

export default function PlanPage() {
  return (
    <>
      <Header />
      <main>
        <Suspense
          fallback={
            <p className="wrap py-14" role="status">
              {messagesMap[DEFAULT_LOCALE].planPage.states.loading}
            </p>
          }
        >
          <PlanFromQuery />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
