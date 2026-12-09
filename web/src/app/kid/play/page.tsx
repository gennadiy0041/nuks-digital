import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { KidPlayDemo } from "@/components/kid/kid-play-demo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("kid.play");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * Мини-игры детского режима без входа и без занятия (демо для жюри и родителей).
 * Статический маршрут /kid/play важнее динамического /kid/[token]. Ничего не пишет в базу.
 */
export default function KidPlayPage() {
  return <KidPlayDemo />;
}
