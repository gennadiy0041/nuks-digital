"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getParentT } from "@/components/parent/intl";
import {
  FamilyError,
  PARENT_NAME_MAX,
  PARENT_NAME_MIN,
  PASSWORD_MAX,
  PASSWORD_MIN,
  isInviteToken,
} from "@/components/parent/rules";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { acceptParentInvite, lookupInvite } from "@/lib/dal/parents";
import { clientKey, consumeRateLimit, emailKey, isRateLimited, RATE_RULES, resetRateLimit } from "@/lib/dal/pilot";

/**
 * Принятие приглашения родителя: вошедший пользователь — одной кнопкой; новый — регистрация (имя, email, пароль,
 * согласие с политикой) и сразу принятие; есть аккаунт — вход и принятие. Затем — кабинет родителя.
 * Лимиты попыток — те же, что у регистрации и входа (lib/dal/pilot.ts).
 */

type Field = "name" | "email" | "password" | "agree";
export type InviteFormState =
  | { ok?: undefined }
  | { ok: false; error?: string; code?: "emailTaken"; fieldErrors?: Partial<Record<Field, string>>; values?: { name?: string; email?: string } };

function text(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function raw(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

async function inviteError(e: unknown): Promise<string> {
  const t = await getParentT("errors");
  return e instanceof FamilyError ? t(e.code) : t("generic");
}

/** Ошибка для недействительной ссылки (без подробностей о ребёнке). */
function lookupError(state: "used" | "stopped" | "expired" | "invalid"): FamilyError {
  return new FamilyError(state === "stopped" ? "stopped" : state === "expired" ? "inviteExpired" : state === "used" ? "inviteUsed" : "inviteGone");
}

function welcomePath(childId: string): string {
  return `/parent/children/${childId}?welcome=1`;
}

/** Вошедший пользователь принимает приглашение. */
export async function acceptInviteAction(token: string): Promise<{ ok: false; error: string }> {
  if (!isInviteToken(token)) return { ok: false, error: await inviteError(new FamilyError("inviteGone")) };
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect(`/invite/parent/${token}`);
  let childId: string;
  try {
    ({ childId } = await acceptParentInvite(token, { id: session.user.id }, { newAccount: false }));
  } catch (e) {
    if (e instanceof FamilyError) return { ok: false, error: await inviteError(e) };
    throw e;
  }
  redirect(welcomePath(childId));
}

const signUpSchema = z.object({
  name: z.string().min(PARENT_NAME_MIN, "nameRequired").max(PARENT_NAME_MAX, "nameRequired"),
  email: z.email({ error: "emailInvalid" }).max(254, "emailInvalid"),
  password: z.string().min(PASSWORD_MIN, "passwordShort").max(PASSWORD_MAX, "passwordLong"),
  agree: z.literal("on", { error: "agreeRequired" }),
});

/** Новый аккаунт законного представителя + принятие приглашения. */
export async function signUpAndAcceptAction(token: string, _prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  const t = await getParentT("invite.errors");
  const values = { name: text(form, "name"), email: text(form, "email").toLowerCase() };
  const parsed = signUpSchema.safeParse({ ...values, password: raw(form, "password"), agree: text(form, "agree") || undefined });
  if (!parsed.success) {
    const fieldErrors: Partial<Record<Field, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as Field | undefined;
      if (!key || fieldErrors[key]) continue;
      fieldErrors[key] = t.has(issue.message) ? t(issue.message) : t("generic");
    }
    return { ok: false, fieldErrors, values };
  }

  const h = await headers();
  const limit = await consumeRateLimit("register", clientKey(h), RATE_RULES.register);
  if (!limit.allowed) return { ok: false, error: t("rateLimited"), values };

  const invite = await lookupInvite(token);
  if (invite.state !== "valid") return { ok: false, error: await inviteError(lookupError(invite.state)), values };

  let userId: string;
  try {
    const res = await auth.api.signUpEmail({
      body: { name: parsed.data.name, email: parsed.data.email, password: parsed.data.password },
      headers: h,
    });
    userId = res.user.id;
  } catch (e) {
    const code = isAPIError(e) ? String((e.body as { code?: string } | undefined)?.code ?? "") : "";
    if (code.startsWith("USER_ALREADY_EXISTS")) {
      return { ok: false, code: "emailTaken", fieldErrors: { email: t("emailTaken") }, values };
    }
    if (code === "PASSWORD_TOO_SHORT") return { ok: false, fieldErrors: { password: t("passwordShort") }, values };
    if (code === "PASSWORD_TOO_LONG") return { ok: false, fieldErrors: { password: t("passwordLong") }, values };
    if (code === "INVALID_EMAIL") return { ok: false, fieldErrors: { email: t("emailInvalid") }, values };
    if (isAPIError(e) && e.statusCode === 429) return { ok: false, error: t("rateLimited"), values };
    console.error("invite: sign-up failed", e);
    return { ok: false, error: t("generic"), values };
  }

  let childId: string;
  try {
    // Родитель из демо-центра — тоже демо: удалится вместе с песочницей (lib/auth/accounts.ts → cleanupExpiredDemos).
    if (invite.isDemo) await prisma.user.update({ where: { id: userId }, data: { isDemo: true } });
    ({ childId } = await acceptParentInvite(token, { id: userId }, { newAccount: true }));
  } catch (e) {
    // Ссылка перестала действовать между проверкой и принятием: аккаунт без доступа не оставляем.
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    if (e instanceof FamilyError) return { ok: false, error: await inviteError(e), values };
    throw e;
  }
  redirect(welcomePath(childId));
}

const signInSchema = z.object({
  email: z.email({ error: "emailInvalid" }).max(254, "emailInvalid"),
  password: z.string().min(1, "invalidCredentials").max(PASSWORD_MAX, "invalidCredentials"),
});

/** Вход в существующий аккаунт + принятие приглашения (лимиты неудачных попыток — как у формы входа). */
export async function signInAndAcceptAction(token: string, _prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  const t = await getParentT("invite.errors");
  const values = { email: text(form, "email").toLowerCase() };
  const parsed = signInSchema.safeParse({ email: values.email, password: raw(form, "password") });
  if (!parsed.success) {
    const fieldErrors: Partial<Record<Field, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as Field | undefined;
      if (!key || fieldErrors[key]) continue;
      fieldErrors[key] = t.has(issue.message) ? t(issue.message) : t("generic");
    }
    return { ok: false, fieldErrors, values };
  }

  const invite = await lookupInvite(token);
  if (invite.state !== "valid") return { ok: false, error: await inviteError(lookupError(invite.state)), values };

  const h = await headers();
  const ipKey = clientKey(h);
  const accountKey = emailKey(parsed.data.email);
  const [byIp, byAccount] = await Promise.all([
    isRateLimited("login-ip", ipKey, RATE_RULES.loginIp),
    isRateLimited("login-email", accountKey, RATE_RULES.loginEmail),
  ]);
  if (!byIp.allowed || !byAccount.allowed) return { ok: false, error: t("rateLimited"), values };

  let userId: string;
  try {
    const res = await auth.api.signInEmail({ body: { email: parsed.data.email, password: parsed.data.password }, headers: h });
    userId = res.user.id;
  } catch (e) {
    if (isAPIError(e) && e.statusCode === 429) return { ok: false, error: t("rateLimited"), values };
    if (isAPIError(e) && (e.statusCode === 401 || e.statusCode === 400 || e.statusCode === 403)) {
      await Promise.all([
        consumeRateLimit("login-ip", ipKey, RATE_RULES.loginIp),
        consumeRateLimit("login-email", accountKey, RATE_RULES.loginEmail),
      ]);
      return { ok: false, error: t("invalidCredentials"), values };
    }
    console.error("invite: sign-in failed", e);
    return { ok: false, error: t("generic"), values };
  }
  await resetRateLimit("login-email", accountKey).catch(() => {});

  let childId: string;
  try {
    ({ childId } = await acceptParentInvite(token, { id: userId }, { newAccount: false }));
  } catch (e) {
    if (e instanceof FamilyError) return { ok: false, error: await inviteError(e), values };
    throw e;
  }
  redirect(welcomePath(childId));
}

/** «Это не я — выйти»: выход и снова страница приглашения (уже с формой регистрации). */
export async function signOutForInviteAction(token: string) {
  await auth.api.signOut({ headers: await headers() });
  redirect(isInviteToken(token) ? `/invite/parent/${token}` : "/");
}
