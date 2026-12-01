import { Suspense } from "react";
import { DEFAULT_LOCALE, messagesMap } from "@/i18n/config";
import { ReportFromQuery } from "./ReportFromQuery";

export default function ReportPage() {
  return (
    <Suspense
      fallback={
        <p className="wrap py-14" role="status">
          {messagesMap[DEFAULT_LOCALE].reportPage.states.loading}
        </p>
      }
    >
      <ReportFromQuery />
    </Suspense>
  );
}
