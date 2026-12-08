import { z } from "zod";
import { hashClientIp, pairByCode } from "@/lib/dal/kid";
import { kidJson, readJsonBody } from "@/lib/kid/http";
import { PAIR_CODE_LENGTH } from "@/lib/kid/rules";

const bodySchema = z.strictObject({ code: z.string().regex(new RegExp(`^\\d{${PAIR_CODE_LENGTH}}$`)) });

/**
 * Подключение планшета по 8-значному коду (без входа). Ответ — токен детского экрана одного занятия.
 * Любая попытка, в том числе с неверным телом запроса, списывается с лимита в pairByCode.
 */
export async function POST(request: Request) {
  const ipHash = hashClientIp(request.headers);
  const parsed = bodySchema.safeParse(await readJsonBody(request));
  const result = await pairByCode(parsed.success ? parsed.data.code : "", ipHash);
  if (result.ok) return kidJson({ ok: true, token: result.token });
  return kidJson({ ok: false, error: result.error }, result.error === "rate_limited" ? 429 : 400);
}
