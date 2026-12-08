import type { Metadata } from "next";
import Image from "next/image";
import { OfflineRetry } from "@/components/pwa/offline-retry";
import { PwaScope } from "@/components/pwa/pwa-scope";
import { getPwaTranslations } from "@/lib/offline/messages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getPwaTranslations("offline");
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/**
 * «Нет связи»: service worker (public/sw.js) сохраняет эту страницу при установке и показывает её вместо
 * страницы, которой нет в кэше, когда сеть пропала. Картинка — обычный файл (без оптимизатора next/image),
 * чтобы её адрес был известен заранее и лежал в кэше вместе со страницей.
 */
export default async function OfflinePage() {
  const t = await getPwaTranslations("offline");
  return (
    <main
      data-testid="offline-page"
      className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-5 px-6 py-12 text-center"
    >
      <div className="w-32 sm:w-40">
        <Image
          src="/coaches/bear/ref-still.webp"
          width={574}
          height={768}
          alt={t("bearAlt")}
          unoptimized
          priority
          className="h-auto w-full select-none"
          draggable={false}
        />
      </div>
      <h1 className="font-display text-3xl font-bold text-balance">{t("title")}</h1>
      <p className="max-w-md text-lg text-balance text-muted-foreground">{t("text")}</p>
      <PwaScope sections={["offline"]}>
        <OfflineRetry />
      </PwaScope>
      <ul className="max-w-md space-y-2 rounded-2xl bg-secondary/60 p-4 text-left text-sm leading-snug">
        <li>{t("kidHint")}</li>
        <li>{t("lessonHint")}</li>
      </ul>
    </main>
  );
}
