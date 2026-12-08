"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { clientKey, consumeRateLimit, emailKey, isRateLimited, RATE_RULES, resetRateLimit } from "@/lib/dal/pilot";
import { field, rawField, type FieldErrors, type FormState } from "../_lib/form";
import { safeNextPath } from "../_lib/next-path";

type LoginField = "email" | "password";
export type LoginState = FormState<LoginField>;

const loginSchema = z.object({
  email: z.email({ error: "emailInvalid" }).max(254, "emailInvalid"),
  password: z.string().min(1, "passwordRequired").max(128, "invalidCredentials"),
});

/**
 * Вход по email и паролю. auth.api.signInEmail + nextCookies ставят cookie сессии прямо из Server Action.
 * Лимит неудачных попыток — по хэшу IP и по аккаунту (lib/dal/pilot.ts), успешный вход его не тратит.
 */
export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const t = await getTranslations("marketing");
  const email = (field(form, "email") ?? "").toLowerCase();
  const password = rawField(form, "password");
  const next = safeNextPath(field(form, "next")) ?? "/app";
  const values = { email };

  const parsed = loginSchema.safeParse({ email, password });
  if (!parsed.success) {
    const fieldErrors: FieldErrors<LoginField> = {};
    for (const issue of parsed.error.issues) {
      const name = issue.path[0] as LoginField;
      if (fieldErrors[name]) continue;
      fieldErrors[name] =
        issue.message === "emailInvalid"
          ? t("auth.emailInvalid")
          : issue.message === "passwordRequired"
            ? t("login.errors.passwordRequired")
            : t("login.errors.invalidCredentials");
    }
    return { ok: false, fieldErrors, values };
  }

  const h = await headers();
  const ipKey = clientKey(h);
  const accountKey = emailKey(email);
  const [byIp, byAccount] = await Promise.all([
    isRateLimited("login-ip", ipKey, RATE_RULES.loginIp),
    isRateLimited("login-email", accountKey, RATE_RULES.loginEmail),
  ]);
  if (!byIp.allowed || !byAccount.allowed) return { ok: false, error: t("auth.rateLimited"), values };

  try {
    await auth.api.signInEmail({ body: { email, password }, headers: h });
  } catch (e) {
    if (isAPIError(e) && e.statusCode === 429) return { ok: false, error: t("auth.rateLimited"), values };
    if (isAPIError(e) && (e.statusCode === 401 || e.statusCode === 400 || e.statusCode === 403)) {
      await Promise.all([
        consumeRateLimit("login-ip", ipKey, RATE_RULES.loginIp),
        consumeRateLimit("login-email", accountKey, RATE_RULES.loginEmail),
      ]);
      return { ok: false, error: t("login.errors.invalidCredentials"), values };
    }
    console.error("login: sign-in failed", e);
    return { ok: false, error: t("login.errors.generic"), values };
  }

  await resetRateLimit("login-email", accountKey).catch(() => {});
  redirect(next);
}
