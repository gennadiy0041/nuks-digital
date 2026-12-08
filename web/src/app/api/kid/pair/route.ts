import { z } from "zod";
import { hashClientIp, pairByCode } from "@/lib/dal/kid";
import { kidJson, readJsonBody } from "@/lib/kid/http";

const bodySchema = z.strictObject({ code: z.string().regex(/^\d{6}$/) });

/** Подключение планшета по 6-значному коду (без входа). Ответ — токен детского экрана одного занятия. */
export async function POST(request: Request) {
  const ipHash = hashClientIp(request.headers);
  const parsed = bodySchema.safeParse(await readJsonBody(request));
  const result = await pairByCode(parsed.success ? parsed.data.code : "", ipHash);
  if (result.ok) return kidJson({ ok: true, token: result.token });
  return kidJson({ ok: false, error: result.error }, result.error === "rate_limited" ? 429 : 400);
}
