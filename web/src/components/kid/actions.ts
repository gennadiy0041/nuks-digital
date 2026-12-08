"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/context";
import { ProcessingStoppedError } from "@/lib/dal/access";
import { KidAccessClosedError, getKidAccessStatus, issueKidAccess } from "@/lib/dal/kid";

/** Доступ к детскому экрану — для панели специалиста (сериализуемо). */
export interface KidAccessView {
  token: string;
  code: string | null;
  expiresAt: string | null;
  pairedAt: string | null;
  /** Новое подключение планшета отключило устройства, подключённые раньше. */
  revokedPrevious: boolean;
}

export interface KidAccessStatusView {
  lessonStatus: string;
  available: boolean;
  hasToken: boolean;
  code: string | null;
  expiresAt: string | null;
  pairedAt: string | null;
  exitPin: string;
}

export type KidActionError = "invalid" | "closed" | "stopped";

const issueSchema = z.object({
  lessonId: z.string().min(1).max(64),
  mode: z.enum(["this-device", "tablet"]),
});
const statusSchema = z.object({ lessonId: z.string().min(1).max(64) });

/**
 * Выдать доступ к экрану ребёнка: «this-device» — токен для перехода на этом устройстве;
 * «tablet» — новый токен (прежние устройства отключаются) и 8-значный код на 15 минут (статус подключения сбрасывается).
 */
export async function issueKidAccessAction(
  input: z.input<typeof issueSchema>,
): Promise<{ ok: true; access: KidAccessView } | { ok: false; error: KidActionError }> {
  const parsed = issueSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await requireAuth();
  const { lessonId, mode } = parsed.data;
  try {
    const access = await issueKidAccess(
      ctx,
      lessonId,
      mode === "tablet" ? { code: true, resetPairing: true } : { code: false },
    );
    revalidatePath(`/app/lessons/${lessonId}`);
    return {
      ok: true,
      access: {
        token: access.token,
        code: access.code,
        expiresAt: access.expiresAt?.toISOString() ?? null,
        pairedAt: access.pairedAt?.toISOString() ?? null,
        revokedPrevious: access.revokedPrevious,
      },
    };
  } catch (e) {
    if (e instanceof KidAccessClosedError) return { ok: false, error: "closed" };
    if (e instanceof ProcessingStoppedError) return { ok: false, error: "stopped" };
    throw e;
  }
}

/** Статус подключения планшета (опрос из панели, пока открыт QR-код). Только чтение. */
export async function kidAccessStatusAction(
  input: z.input<typeof statusSchema>,
): Promise<{ ok: true; status: KidAccessStatusView } | { ok: false; error: KidActionError }> {
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await requireAuth();
  const s = await getKidAccessStatus(ctx, parsed.data.lessonId);
  return {
    ok: true,
    status: {
      lessonStatus: s.lessonStatus,
      available: s.available,
      hasToken: !!s.token,
      code: s.code,
      expiresAt: s.expiresAt?.toISOString() ?? null,
      pairedAt: s.pairedAt?.toISOString() ?? null,
      exitPin: s.exitPin,
    },
  };
}
