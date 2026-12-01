"use client";

import { useSearchParams } from "next/navigation";
import { PlanPageClient } from "@/components/plan/PlanPageClient";

export function PlanFromQuery() {
  const params = useSearchParams();
  return (
    <PlanPageClient
      runId={params.get("run")?.trim() || params.get("runId")?.trim()}
      beforeRunId={params.get("before")?.trim()}
      afterRunId={params.get("after")?.trim()}
    />
  );
}
