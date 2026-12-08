import "server-only";
import { DEFAULT_SETTINGS, type EngineSettings } from "@nuks/engine";
import { z } from "zod";
import type { AuthContext } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { settingsFromRow, toJson } from "@/lib/engine-adapter";

export interface SpecialistSettingsView extends EngineSettings {
  kidExitPin: string;
}

/** Настройки специалиста в текущей организации (по умолчанию — §7 спецификации, код выхода 1234). */
export async function getSettings(ctx: Pick<AuthContext, "user" | "org">): Promise<SpecialistSettingsView> {
  const row = await prisma.specialistSettings.findUnique({
    where: { userId_organizationId: { userId: ctx.user.id, organizationId: ctx.org.id } },
  });
  return { ...settingsFromRow(row), kidExitPin: row?.kidExitPin ?? "1234" };
}

/** Настройки по id пользователя (детский экран знает только занятие и его специалиста). */
export async function getSettingsFor(userId: string, organizationId: string): Promise<SpecialistSettingsView> {
  const row = await prisma.specialistSettings.findUnique({
    where: { userId_organizationId: { userId, organizationId } },
  });
  return { ...settingsFromRow(row), kidExitPin: row?.kidExitPin ?? "1234" };
}

export const settingsInputSchema = z.object({
  weights: z
    .object({
      need: z.number().min(0).max(1),
      diff: z.number().min(0).max(1),
      var: z.number().min(0).max(1),
      eng: z.number().min(0).max(1),
    })
    .refine((w) => w.need + w.diff + w.var + w.eng > 0, "Хотя бы один вес должен быть больше нуля"),
  target: z.number().min(0.5).max(0.9),
  sessionMin: z.number().int().min(10).max(60),
  gamification: z.boolean(),
  showScores: z.boolean(),
  kidExitPin: z.string().regex(/^\d{4}$/, "Код — 4 цифры"),
});
export type SettingsInput = z.infer<typeof settingsInputSchema>;

export async function updateSettings(ctx: AuthContext, input: SettingsInput) {
  const data = settingsInputSchema.parse(input);
  await prisma.specialistSettings.upsert({
    where: { userId_organizationId: { userId: ctx.user.id, organizationId: ctx.org.id } },
    create: {
      userId: ctx.user.id,
      organizationId: ctx.org.id,
      weights: toJson(data.weights),
      target: data.target,
      sessionMin: data.sessionMin,
      gamification: data.gamification,
      showScores: data.showScores,
      kidExitPin: data.kidExitPin,
    },
    update: {
      weights: toJson(data.weights),
      target: data.target,
      sessionMin: data.sessionMin,
      gamification: data.gamification,
      showScores: data.showScores,
      kidExitPin: data.kidExitPin,
    },
  });
  await logAudit(ctx, "settings.update", {
    payload: { weights: data.weights, target: data.target, sessionMin: data.sessionMin },
  });
}

export const DEFAULT_ENGINE_SETTINGS = DEFAULT_SETTINGS;
