import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CoachImage } from "@/components/coach-image";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  // Корневой шаблон «%s · NUKS Digital» применяется и к странице 404.
  return { title: t("errors.notFound"), robots: { index: false, follow: false } };
}

export default async function NotFound() {
  const t = await getTranslations("common.notFound");
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <div className="w-40">
        <CoachImage coach="owl" alt={t("coachAlt")} />
      </div>
      <h1 className="font-display text-3xl font-bold">{t("title")}</h1>
      <p className="text-lg text-muted-foreground">{t("text")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/app" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover">
          {t("toCabinet")}
        </Link>
        <Link href="/" className="inline-flex min-h-11 items-center rounded-xl border px-5 font-semibold hover:bg-secondary">
          {t("toHome")}
        </Link>
      </div>
    </main>
  );
}
