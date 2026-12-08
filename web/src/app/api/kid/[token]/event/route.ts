import { recordKidEvent } from "@/lib/dal/kid";
import { kidJson, kidLang, readJsonBody } from "@/lib/kid/http";

/** Событие с экрана ребёнка: «Готово!», переход на станцию, сырые данные мини-игры (метрики считает сервер). */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const body = await readJsonBody(request);
  const result = await recordKidEvent(token, body, await kidLang());
  if (!result.ok) return kidJson({ ok: false, error: result.error }, result.status);
  return kidJson({ ok: true, state: result.state, stars: result.stars ?? null });
}
