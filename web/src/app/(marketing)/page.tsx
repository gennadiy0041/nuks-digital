import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Audiences } from "@/components/marketing/landing/audiences";
import { Evidence } from "@/components/marketing/landing/evidence";
import { Hero } from "@/components/marketing/landing/hero";
import { HowItWorks } from "@/components/marketing/landing/how-it-works";
import { KidSection } from "@/components/marketing/landing/kid-section";
import { PilotSection } from "@/components/marketing/landing/pilot-section";
import { Pricing } from "@/components/marketing/landing/pricing";
import { Problem } from "@/components/marketing/landing/problem";
import { Safety } from "@/components/marketing/landing/safety";
import { Team } from "@/components/marketing/landing/team";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.meta");
  return {
    title: { absolute: t("landingTitle") },
    description: t("landingDescription"),
    // openGraph страницы целиком заменяет openGraph макета — картинку повторяем.
    openGraph: {
      type: "website",
      locale: "ru_KZ",
      siteName: "NUKS Digital",
      title: t("landingTitle"),
      description: t("landingDescription"),
      url: "/",
      images: [{ url: "/og.png", width: 1200, height: 630, alt: t("ogAlt") }],
    },
    alternates: { canonical: "/" },
  };
}

/** Лендинг: серверные компоненты, из клиентского кода — только форма заявки и меню шапки. */
export default function HomePage() {
  return (
    <>
      <Hero />
      <Problem />
      <HowItWorks />
      <Audiences />
      <KidSection />
      <Safety />
      <Evidence />
      <Pricing />
      <Team />
      <PilotSection />
    </>
  );
}
