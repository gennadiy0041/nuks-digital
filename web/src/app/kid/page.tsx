import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { KidPairScreen } from "@/components/kid/kid-pair-screen";
import { KidInstallHint } from "@/components/pwa/kid-install-hint";
import { KidResumeLesson } from "@/components/pwa/kid-resume-lesson";
import { PwaScope } from "@/components/pwa/pwa-scope";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("kid.meta");
  return { title: t("pairTitle"), robots: { index: false, follow: false } };
}

/**
 * Подключение планшета ребёнка по 6-значному коду с экрана специалиста.
 * В углах — для взрослого: подсказка, как установить экран занятия на планшет, и «Вернуться к занятию», если
 * незаконченное занятие уже открывали на этом планшете (оно работает из кэша и без сети). Во время занятия их нет.
 */
export default function KidPairPage() {
  return (
    <>
      <KidPairScreen />
      <PwaScope namespaces={["common"]} sections={["install", "resume"]}>
        <KidResumeLesson />
        <KidInstallHint />
      </PwaScope>
    </>
  );
}
