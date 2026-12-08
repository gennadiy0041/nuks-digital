import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { KidPairScreen } from "@/components/kid/kid-pair-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("kid.meta");
  return { title: t("pairTitle"), robots: { index: false, follow: false } };
}

/** Подключение планшета ребёнка по 6-значному коду с экрана специалиста. */
export default function KidPairPage() {
  return <KidPairScreen />;
}
