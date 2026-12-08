import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { getLessonState } from "@/lib/dal/lessons";

/**
 * Живое состояние занятия для экрана специалиста (опрос ~2,5 с, пока занятие идёт).
 * Доступ проверяется здесь же: вход + организация/специалист (childScope). Чужое занятие — 404.
 */
const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  }
  const state = await getLessonState(ctx, id);
  if (!state) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  return NextResponse.json(state, { headers: NO_STORE });
}
