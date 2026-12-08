"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getTeamT } from "@/components/team/intl";
import { auth } from "@/lib/auth";
import {
  clientKey,
  consumeRateLimit,
  emailKey,
  isRateLimited,
  RATE_RULES,
  resetRateLimit,
} from "@/lib/dal/pilot";
import { isInviteTokenFormat } from "@/components/team/team-rules";
import {
  TITLE_MAX,
  TeamError,
  acceptStaffInvite,
  deleteUserWithoutMemberships,
  findStaffInvite,
  isInviteUsable,
  isMemberOf,
  markUserDemo,
  setActiveOrganization,
} from "@/lib/dal/team";

type Field = "name" | "email" | "password" | "title" | "agree";

/** Состояние форм приглашения для useActionState. `values` возвращаются при ошибке (кроме пароля). */
export type JoinState =
  | { ok?: undefined }
  | {
      ok: false;
      error?: string;
      code?: "emailTaken" | "inviteGone";
      fieldErrors?: Partial<Record<Field, string>>;
      values?: Partial<Record<Field, string>>;
    };

function str(form: FormData, name: string): string {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
}

function rawPassword(form: FormData): string {
  const v = form.get("password");
  return typeof v === "string" ? v : "";
}

function tokenOf(form: FormData): string | null {
  const v = form.get("token");
  return typeof v === "string" && isInviteTokenFormat(v) ? v : null;
}

const invitePath = (token: string) => `/invite/staff/${token}`;

/** Приглашение по токену, если оно ещё действует (иначе null — ничего не раскрываем). */
async function usableInvite(token: string | null) {
  if (!token) return null;
  const invite = await findStaffInvite(token);
  return invite && isInviteUsable(invite) ? invite : null;
}

/* ───────────────────────── Уже вошёл ───────────────────────── */

/** «Присоединиться к команде» для вошедшего пользователя → участник центра, центр активен в сессии → /app. */
export async function joinSignedInAction(_prev: JoinState, form: FormData): Promise<JoinState> {
  const t = await getTeamT("join");
  const token = tokenOf(form);
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });
  if (!token) return { ok: false, code: "inviteGone", error: t("invalidText") };
  if (!session) redirect(invitePath(token));

  let organizationId: string;
  try {
    ({ organizationId } = await acceptStaffInvite(token, session.user.id));
  } catch (e) {
    if (e instanceof TeamError) return { ok: false, code: "inviteGone", error: t("invalidText") };
    throw e;
  }
  await setActiveOrganization({ id: session.session.id }, session.user.id, organizationId);
  redirect("/app");
}

/** «Перейти в кабинет» для того, кто уже в команде: делает этот центр активным. */
export async function openInvitedCabinetAction(form: FormData): Promise<void> {
  const token = tokenOf(form);
  const session = await auth.api.getSession({ headers: await headers() });
  if (!token || !session) redirect("/app");
  const invite = await findStaffInvite(token);
  if (invite && (await isMemberOf(session.user.id, invite.organizationId))) {
    await setActiveOrganization({ id: session.session.id }, session.user.id, invite.organizationId);
  }
  redirect("/app");
}

/** «Выйти и войти другим аккаунтом» — остаёмся на странице приглашения. */
export async function signOutForInviteAction(form: FormData): Promise<void> {
  const token = tokenOf(form);
  await auth.api.signOut({ headers: await headers() }).catch(() => {});
  redirect(token ? invitePath(token) : "/");
}

/* ───────────────────────── Новый аккаунт ───────────────────────── */

const signUpSchema = z.object({
  name: z.string().min(2, "nameRequired").max(80, "tooLong"),
  email: z.email({ error: "emailInvalid" }).max(254, "emailInvalid"),
  password: z.string().min(8, "passwordShort").max(128, "passwordLong"),
  title: z.string().max(TITLE_MAX, "tooLong"),
  agree: z.literal("on", { error: "agreeRequired" }),
});

/**
 * Регистрация по приглашению: аккаунт (Better Auth, argon2id) → участник центра с ролью из приглашения → /app.
 * Если вступить не удалось (приглашение успели отозвать или использовать) — аккаунт удаляется, чтобы не остался без центра.
 * Аккаунт, созданный по приглашению демо-центра, тоже демо и удаляется суточной очисткой.
 */
export async function signUpAndJoinAction(_prev: JoinState, form: FormData): Promise<JoinState> {
  const t = await getTeamT("join");
  const token = tokenOf(form);
  const values: Partial<Record<Field, string>> = {
    name: str(form, "name"),
    email: str(form, "email").toLowerCase(),
    title: str(form, "title"),
    agree: str(form, "agree"),
  };

  const parsed = signUpSchema.safeParse({ ...values, password: rawPassword(form) });
  if (!parsed.success) {
    const fieldErrors: Partial<Record<Field, string>> = {};
    for (const issue of parsed.error.issues) {
      const name = issue.path[0] as Field | undefined;
      if (!name || fieldErrors[name]) continue;
      fieldErrors[name] = t.has(`errors.${issue.message}`) ? t(`errors.${issue.message}`) : t("errors.generic");
    }
    return { ok: false, fieldErrors, values };
  }

  const invite = await usableInvite(token);
  if (!token || !invite) return { ok: false, code: "inviteGone", error: t("invalidText") };

  const h = await headers();
  const limit = await consumeRateLimit("register", clientKey(h), RATE_RULES.register);
  if (!limit.allowed) return { ok: false, error: t("errors.rateLimited"), values };

  const data = parsed.data;
  let res: Awaited<ReturnType<typeof auth.api.signUpEmail>>;
  try {
    res = await auth.api.signUpEmail({ body: { name: data.name, email: data.email, password: data.password }, headers: h });
  } catch (e) {
    const code = isAPIError(e) ? String((e.body as { code?: string } | undefined)?.code ?? "") : "";
    if (code.startsWith("USER_ALREADY_EXISTS")) {
      return { ok: false, code: "emailTaken", fieldErrors: { email: t("errors.emailTaken") }, values };
    }
    if (code === "PASSWORD_TOO_SHORT") return { ok: false, fieldErrors: { password: t("errors.passwordShort") }, values };
    if (code === "PASSWORD_TOO_LONG") return { ok: false, fieldErrors: { password: t("errors.passwordLong") }, values };
    if (code === "INVALID_EMAIL") return { ok: false, fieldErrors: { email: t("errors.emailInvalid") }, values };
    if (isAPIError(e) && e.statusCode === 429) return { ok: false, error: t("errors.rateLimited"), values };
    console.error("staff invite: sign-up failed", e);
    return { ok: false, error: t("errors.generic"), values };
  }

  let organizationId: string;
  try {
    if (invite.organization.isDemo) await markUserDemo(res.user.id);
    ({ organizationId } = await acceptStaffInvite(token, res.user.id, { title: data.title || null, newAccount: true }));
  } catch (e) {
    await deleteUserWithoutMemberships(res.user.id);
    if (e instanceof TeamError) return { ok: false, code: "inviteGone", error: t("invalidText") };
    throw e;
  }
  if (res.token) await setActiveOrganization({ token: res.token }, res.user.id, organizationId);
  redirect("/app");
}

/* ───────────────────────── Уже есть аккаунт ───────────────────────── */

const signInSchema = z.object({
  email: z.email({ error: "emailInvalid" }).max(254, "emailInvalid"),
  password: z.string().min(1, "passwordRequired").max(128, "invalidCredentials"),
});

/**
 * Вход по email и паролю на странице приглашения и сразу вступление в команду.
 * Лимиты неудачных попыток — общие с формой входа (по хэшу IP и по аккаунту, lib/dal/pilot.ts).
 */
export async function signInAndJoinAction(_prev: JoinState, form: FormData): Promise<JoinState> {
  const t = await getTeamT("join");
  const token = tokenOf(form);
  const email = str(form, "email").toLowerCase();
  const values = { email };
  const parsed = signInSchema.safeParse({ email, password: rawPassword(form) });
  if (!parsed.success) {
    const fieldErrors: Partial<Record<Field, string>> = {};
    for (const issue of parsed.error.issues) {
      const name = issue.path[0] as Field | undefined;
      if (!name || fieldErrors[name]) continue;
      fieldErrors[name] = t.has(`errors.${issue.message}`) ? t(`errors.${issue.message}`) : t("errors.generic");
    }
    return { ok: false, fieldErrors, values };
  }

  if (!token || !(await usableInvite(token))) return { ok: false, code: "inviteGone", error: t("invalidText") };

  const h = await headers();
  const ipKey = clientKey(h);
  const accountKey = emailKey(email);
  const [byIp, byAccount] = await Promise.all([
    isRateLimited("login-ip", ipKey, RATE_RULES.loginIp),
    isRateLimited("login-email", accountKey, RATE_RULES.loginEmail),
  ]);
  if (!byIp.allowed || !byAccount.allowed) return { ok: false, error: t("errors.rateLimited"), values };

  let signedIn: Awaited<ReturnType<typeof auth.api.signInEmail>>;
  try {
    signedIn = await auth.api.signInEmail({ body: { email, password: parsed.data.password }, headers: h });
  } catch (e) {
    if (isAPIError(e) && e.statusCode === 429) return { ok: false, error: t("errors.rateLimited"), values };
    if (isAPIError(e) && (e.statusCode === 401 || e.statusCode === 400 || e.statusCode === 403)) {
      await Promise.all([
        consumeRateLimit("login-ip", ipKey, RATE_RULES.loginIp),
        consumeRateLimit("login-email", accountKey, RATE_RULES.loginEmail),
      ]);
      return { ok: false, error: t("errors.invalidCredentials"), values };
    }
    console.error("staff invite: sign-in failed", e);
    return { ok: false, error: t("errors.generic"), values };
  }
  await resetRateLimit("login-email", accountKey).catch(() => {});

  let organizationId: string;
  try {
    ({ organizationId } = await acceptStaffInvite(token, signedIn.user.id));
  } catch (e) {
    // Вход уже выполнен: страница приглашения покажет, что ссылка не действует.
    if (e instanceof TeamError) redirect(invitePath(token));
    throw e;
  }
  if (signedIn.token) await setActiveOrganization({ token: signedIn.token }, signedIn.user.id, organizationId);
  redirect("/app");
}
