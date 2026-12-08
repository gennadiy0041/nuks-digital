import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { KidApp } from "@/components/kid/kid-app";
import { getKidState, isKidToken } from "@/lib/dal/kid";
import { kidLang } from "@/lib/kid/http";
import { safeReturnPath } from "@/lib/kid/paths";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("kid.meta");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * Экран ребёнка: доступ только по токену одного занятия, без входа.
 * В состоянии — только имя ребёнка, тренер и упражнения (см. src/lib/dal/kid.ts).
 * `?return=/app/…` — куда вернуться после выхода с кодом взрослого (только страницы кабинета).
 */
export default async function KidLessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const state = isKidToken(token) ? await getKidState(token, { lang: await kidLang() }) : null;
  return <KidApp token={token} initialState={state} returnTo={safeReturnPath(query.return)} />;
}
