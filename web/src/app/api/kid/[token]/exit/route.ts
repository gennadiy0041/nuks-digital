import { z } from "zod";
import { verifyExitPin } from "@/lib/dal/kid";
import { kidJson, readJsonBody } from "@/lib/kid/http";

const bodySchema = z.strictObject({ pin: z.string().max(8) });

/** Выход из детского режима: проверка кода взрослого (настройка специалиста). */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const parsed = bodySchema.safeParse(await readJsonBody(request));
  if (!parsed.success) return kidJson({ ok: false, error: "invalid" }, 400);
  const result = await verifyExitPin(token, parsed.data.pin);
  if (!result.ok) return kidJson({ ok: false, error: result.error }, result.status);
  return kidJson({ ok: true });
}
