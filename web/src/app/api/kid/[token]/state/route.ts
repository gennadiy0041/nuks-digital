import type { NextRequest } from "next/server";
import { getKidState } from "@/lib/dal/kid";
import { kidJson, kidLang } from "@/lib/kid/http";

/**
 * Состояние детского экрана (опрос каждые ~1,5 с). `?hello=1` — первое открытие на устройстве:
 * специалист видит «экран ребёнка подключён».
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const state = await getKidState(token, {
    lang: await kidLang(),
    touch: request.nextUrl.searchParams.get("hello") === "1",
  });
  if (!state) return kidJson({ ok: false, error: "not_found" }, 404);
  return kidJson({ ok: true, state });
}
