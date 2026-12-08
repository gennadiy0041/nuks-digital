"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { registerAccount } from "@/lib/auth/accounts";
import { clientKey, consumeRateLimit, RATE_RULES } from "@/lib/dal/pilot";
import { field, rawField, type FieldErrors, type FormState } from "../_lib/form";

type RegisterField = "name" | "email" | "password" | "kind" | "orgName" | "city" | "title" | "agree";
export type RegisterState = FormState<RegisterField>;

const registerSchema = z
  .object({
    name: z.string({ error: "nameRequired" }).min(2, "nameRequired").max(80, "tooLong"),
    email: z.email({ error: "emailInvalid" }).max(254, "emailInvalid"),
    password: z.string().min(8, "passwordShort").max(128, "passwordLong"),
    kind: z.enum(["center", "private"], { error: "generic" }),
    orgName: z.string().max(120, "tooLong").optional(),
    city: z.string().max(80, "tooLong").optional(),
    title: z.string().max(80, "tooLong").optional(),
    agree: z.literal("on", { error: "agreeRequired" }),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "center" && !v.orgName) ctx.addIssue({ code: "custom", path: ["orgName"], message: "orgRequired" });
  });

const MESSAGE_KEYS: Record<string, string> = {
  nameRequired: "register.errors.nameRequired",
  emailInvalid: "auth.emailInvalid",
  passwordShort: "register.errors.passwordShort",
  passwordLong: "register.errors.passwordLong",
  orgRequired: "register.errors.orgRequired",
  agreeRequired: "register.errors.agreeRequired",
  tooLong: "register.errors.tooLong",
};

/**
 * Регистрация центра или частного специалиста: registerAccount (lib/auth/accounts.ts) создаёт пользователя,
 * организацию и ставит cookie сессии. Лимит регистраций — по хэшу IP.
 */
export async function register(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  const t = await getTranslations("marketing");
  const kind = field(form, "kind") === "private" ? "private" : "center";
  const values: Partial<Record<RegisterField, string>> = {
    name: field(form, "name"),
    email: field(form, "email")?.toLowerCase(),
    kind,
    orgName: kind === "center" ? field(form, "orgName") : undefined,
    city: field(form, "city"),
    title: field(form, "title"),
  };
  const agree = field(form, "agree");

  const parsed = registerSchema.safeParse({ ...values, password: rawField(form, "password"), agree });
  if (!parsed.success) {
    const fieldErrors: FieldErrors<RegisterField> = {};
    for (const issue of parsed.error.issues) {
      const name = issue.path[0] as RegisterField | undefined;
      if (!name || fieldErrors[name]) continue;
      const key = MESSAGE_KEYS[issue.message];
      fieldErrors[name] = key ? t(key) : t("register.errors.generic");
    }
    // superRefine не запускается, пока в объекте есть другие ошибки, — пустое название центра показываем сразу со всеми.
    if (kind === "center" && !values.orgName && !fieldErrors.orgName) fieldErrors.orgName = t("register.errors.orgRequired");
    return { ok: false, fieldErrors, values: { ...values, agree } };
  }

  const limit = await consumeRateLimit("register", clientKey(await headers()), RATE_RULES.register);
  if (!limit.allowed) return { ok: false, error: t("register.errors.rateLimited"), values: { ...values, agree } };

  const data = parsed.data;
  try {
    await registerAccount({
      name: data.name,
      email: data.email,
      password: data.password,
      kind: data.kind,
      orgName: data.kind === "center" ? data.orgName : undefined,
      city: data.city,
      title: data.title,
    });
  } catch (e) {
    const code = isAPIError(e) ? String((e.body as { code?: string } | undefined)?.code ?? "") : "";
    if (code.startsWith("USER_ALREADY_EXISTS")) {
      return {
        ok: false,
        code: "emailTaken",
        fieldErrors: { email: t("register.errors.emailTaken") },
        values: { ...values, agree },
      };
    }
    if (code === "PASSWORD_TOO_SHORT") {
      return { ok: false, fieldErrors: { password: t("register.errors.passwordShort") }, values: { ...values, agree } };
    }
    if (code === "PASSWORD_TOO_LONG") {
      return { ok: false, fieldErrors: { password: t("register.errors.passwordLong") }, values: { ...values, agree } };
    }
    if (code === "INVALID_EMAIL") {
      return { ok: false, fieldErrors: { email: t("auth.emailInvalid") }, values: { ...values, agree } };
    }
    if (isAPIError(e) && e.statusCode === 429) {
      return { ok: false, error: t("register.errors.rateLimited"), values: { ...values, agree } };
    }
    console.error("register: failed", e);
    return { ok: false, error: t("register.errors.generic"), values: { ...values, agree } };
  }

  redirect("/app");
}
