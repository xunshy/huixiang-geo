import { ReportClient } from "@/components/report/ReportClient";

interface ReportPageProps {
  searchParams?: Promise<{ run?: string; runId?: string }>;
}

export default async function ReportPage({ searchParams }: ReportPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const runId = params?.run?.trim() || params?.runId?.trim() || "";

  return <ReportClient runId={runId} />;
}
