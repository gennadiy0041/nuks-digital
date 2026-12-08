import "server-only";
import { getTranslations } from "next-intl/server";
import { ProcessingStoppedError } from "@/lib/dal/access";
import { LessonActionError } from "@/lib/dal/lessons";

/** Результат Server Action занятия и плана. */
export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

/**
 * Ошибки предметной логики → понятный текст. Всё остальное (notFound(), redirect(), сбои) пробрасывается дальше:
 * notFound() для чужих данных должен сработать, а не превратиться в «ошибку сохранения».
 */
export async function actionError(e: unknown): Promise<{ ok: false; error: string }> {
  const t = await getTranslations("lesson.errors");
  if (e instanceof LessonActionError) return { ok: false, error: t(e.code) };
  if (e instanceof ProcessingStoppedError) return { ok: false, error: t("processingStopped") };
  throw e;
}

export async function invalidInput(): Promise<{ ok: false; error: string }> {
  const t = await getTranslations("lesson.errors");
  return { ok: false, error: t("invalidInput") };
}
