import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { DetectPreview } from "@/components/DetectPreview";
import { ReportPreview } from "@/components/ReportPreview";
import { PlanPreview } from "@/components/PlanPreview";
import { ServicePlans } from "@/components/ServicePlans";
import { Footer } from "@/components/Footer";

export default function HomePage() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <DetectPreview />
        <ReportPreview />
        <PlanPreview />
        <ServicePlans />
      </main>
      <Footer />
    </>
  );
}
