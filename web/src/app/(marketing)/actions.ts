"use server";

import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { clientKey, consumeRateLimit, createPilotRequest, RATE_RULES } from "@/lib/dal/pilot";
import { field, type FieldErrors } from "./_lib/form";
import { isContact, PILOT_LIMITS, PILOT_ROLES, type PilotField, type PilotState } from "./_lib/pilot";

const pilotSchema = z.object({
  name: z.string({ error: "nameRequired" }).min(1, "nameRequired").max(PILOT_LIMITS.name, "tooLong"),
  org: z.string().max(PILOT_LIMITS.org, "tooLong").optional(),
  city: z.string().max(PILOT_LIMITS.city, "tooLong").optional(),
  role: z.enum(PILOT_ROLES, { error: "invalid" }).optional(),
  contact: z
    .string({ error: "contactRequired" })
    .min(1, "contactRequired")
    .max(PILOT_LIMITS.contact, "tooLong")
    .refine(isContact, "contactInvalid"),
  message: z.string().max(PILOT_LIMITS.message, "tooLong").optional(),
});

const ERROR_KEYS = new Set(["nameRequired", "contactRequired", "contactInvalid", "tooLong"]);

/**
 * Заявка на пилот с лендинга. Без входа: защищена honeypot-полем и лимитом заявок с одного адреса (хэш IP).
 * В журнал действий (AuditLog) не пишется: у заявки нет организации.
 */
export async function submitPilotRequest(_prev: PilotState, form: FormData): Promise<PilotState> {
  const t = await getTranslations("marketing.pilot");
  const values: Partial<Record<PilotField, string>> = {
    name: field(form, "name"),
    org: field(form, "org"),
    city: field(form, "city"),
    role: field(form, "role"),
    contact: field(form, "contact"),
    message: field(form, "message"),
  };

  const key = clientKey(await headers());

  // Honeypot: люди это поле не видят. Боту отвечаем «успехом», но ничего не сохраняем.
  if (field(form, "website")) {
    await consumeRateLimit("pilot", key, RATE_RULES.pilot);
    return { ok: true, contact: values.contact ?? "" };
  }

  const parsed = pilotSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: FieldErrors<PilotField> = {};
    for (const issue of parsed.error.issues) {
      const name = issue.path[0] as PilotField | undefined;
      if (!name || fieldErrors[name]) continue;
      fieldErrors[name] = ERROR_KEYS.has(issue.message) ? t(`errors.${issue.message}`) : t("errors.invalid");
    }
    return { ok: false, error: t("errors.invalid"), fieldErrors, values };
  }

  const limit = await consumeRateLimit("pilot", key, RATE_RULES.pilot);
  if (!limit.allowed) return { ok: false, error: t("errors.rateLimited"), values };

  const data = parsed.data;
  try {
    await createPilotRequest({
      name: data.name,
      org: data.org,
      city: data.city,
      role: data.role ? t(`roles.${data.role}`) : null,
      contact: data.contact,
      message: data.message,
    });
  } catch (e) {
    console.error("pilot: failed to save request", e);
    return { ok: false, error: t("errors.generic"), values };
  }
  return { ok: true, contact: data.contact };
}
