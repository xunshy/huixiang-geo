import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PlanPageClient } from "@/components/plan/PlanPageClient";
import { LOCALE_COOKIE, messagesMap, normalizeLocale } from "@/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);
  const meta = messagesMap[locale].planPage.meta;
  return {
    title: meta.title,
    description: meta.description,
  };
}

interface PlanPageProps {
  searchParams?: Promise<{
    run?: string;
    runId?: string;
    before?: string;
    after?: string;
  }>;
}

export default async function PlanPage({ searchParams }: PlanPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const runId = params?.run?.trim() || params?.runId?.trim() || "";
  const beforeRunId = params?.before?.trim() || "";
  const afterRunId = params?.after?.trim() || "";

  return (
    <>
      <Header />
      <main>
        <PlanPageClient
          runId={runId}
          beforeRunId={beforeRunId}
          afterRunId={afterRunId}
        />
      </main>
      <Footer />
    </>
  );
}
