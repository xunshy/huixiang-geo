import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { DetectWizard } from "@/components/detect/DetectWizard";

export default function DetectPage() {
  return (
    <>
      <Header />
      <main>
        <DetectWizard />
      </main>
      <Footer />
    </>
  );
}
