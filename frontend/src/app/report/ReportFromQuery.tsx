"use client";

import { useSearchParams } from "next/navigation";
import { ReportClient } from "@/components/report/ReportClient";

export function ReportFromQuery() {
  const params = useSearchParams();
  const runId = params.get("run")?.trim() || params.get("runId")?.trim();
  return <ReportClient runId={runId} />;
}
