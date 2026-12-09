import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Lang } from "@nuks/engine";
import {
  FamilyError,
  INVITE_LIST_DAYS,
  INVITE_TTL_DAYS,
  MAX_PENDING_INVITES,
  firstName,
  isInviteToken,
} from "@/components/parent/rules";
import { logAudit, logAuditFor } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { getAuthContext, type AuthContext } from "@/lib/auth/context";
import { getGuardedChild, getParentContext, requireParent, type GuardedChild, type ParentContext } from "@/lib/auth/parent";
import { CONSENT_VERSION, GUARDIAN_RELATIONS } from "@/lib/consent";
import { prisma } from "@/lib/db";
import { getAccessibleChild } from "@/lib/dal/access";
import { listDataRequests, type DataRequestView } from "@/lib/dal/data-requests";
import { listHomeTasks, type HomeTaskView } from "@/lib/dal/homework";
import { buildParentReport, type ParentReport, type ReportPeriod } from "@/lib/dal/reports";

/**
 * Семья ребёнка: приглашения родителей (специалист передаёт ссылку сам, в БД — только sha256 токена),
 * доступ законных представителей, их согласие и данные кабинета родителя.
 * Родитель видит только своих детей (child_guardian); специалист — только детей в своём childScope.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type GuardianRelation = (typeof GUARDIAN_RELATIONS)[number];
export const relationSchema = z.enum(GUARDIAN_RELATIONS);

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function assertInvitable(child: { status: string }) {
  if (child.status === "archived") throw new FamilyError("archived");
  if (child.status !== "active") throw new FamilyError("stopped");
}

/* ───────────────────────── Специалист: доступ семьи ───────────────────────── */

export interface GuardianRow {
  id: string;
  name: string;
  email: string;
  relation: string;
  since: Date;
}

export interface InviteRow {
  id: string;
  relation: string;
  createdAt: Date;
  expiresAt: Date;
  expired: boolean;
}

/** Ребёнок (с проверкой доступа), законные представители с доступом и ожидающие приглашения. */
export async function getFamilyAccess(ctx: AuthContext, childId: string, now = new Date()) {
  const child = await getAccessibleChild(ctx, childId);
  const [guardians, invites] = await Promise.all([
    prisma.childGuardian.findMany({
      where: { childId: child.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, relation: true, createdAt: true, user: { select: { name: true, email: true } } },
    }),
    prisma.parentInvite.findMany({
      where: {
        childId: child.id,
        organizationId: ctx.org.id,
        acceptedAt: null,
        revokedAt: null,
        createdAt: { gte: new Date(now.getTime() - INVITE_LIST_DAYS * DAY_MS) },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, relation: true, createdAt: true, expiresAt: true },
    }),
  ]);
  return {
    child,
    guardians: guardians.map(
      (g): GuardianRow => ({ id: g.id, name: g.user.name, email: g.user.email, relation: g.relation, since: g.createdAt }),
    ),
    invites: invites.map((i): InviteRow => ({ ...i, expired: i.expiresAt <= now })),
  };
}

/**
 * Новое приглашение: 32 случайных байта (base64url) — ссылка для родителя; в БД только sha256.
 * Ссылка возвращается один раз — показать её снова нельзя (только отозвать и создать новую).
 */
export async function createParentInvite(ctx: AuthContext, childId: string, relation: string, now = new Date()) {
  const rel = relationSchema.safeParse(relation);
  if (!rel.success) throw new FamilyError("validation");
  const child = await getAccessibleChild(ctx, childId);
  assertInvitable(child);

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + INVITE_TTL_DAYS * DAY_MS);
  const invite = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM child WHERE id = ${child.id} FOR UPDATE`;
    const pending = await tx.parentInvite.count({
      where: { childId: child.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
    });
    if (pending >= MAX_PENDING_INVITES) throw new FamilyError("tooManyInvites");
    return tx.parentInvite.create({
      data: {
        childId: child.id,
        organizationId: ctx.org.id,
        tokenHash: hashToken(token),
        relation: rel.data,
        createdById: ctx.user.id,
        createdAt: now,
        expiresAt,
      },
      select: { id: true },
    });
  });
  await logAudit(ctx, "parent.invite", {
    childId: child.id,
    payload: { inviteId: invite.id, relation: rel.data, expiresAt: expiresAt.toISOString() },
  });
  return { token, expiresAt, inviteId: invite.id };
}

/** Отозвать (или убрать истёкшее) приглашение: ссылка перестаёт работать. */
export async function revokeParentInvite(ctx: AuthContext, childId: string, inviteId: string, now = new Date()) {
  const child = await getAccessibleChild(ctx, childId);
  const res = await prisma.parentInvite.updateMany({
    where: { id: inviteId, childId: child.id, organizationId: ctx.org.id, acceptedAt: null, revokedAt: null },
    data: { revokedAt: now },
  });
  if (res.count === 0) throw new FamilyError("inviteGone");
  await logAudit(ctx, "parent.revoke", { childId: child.id, payload: { kind: "invite", inviteId } });
}

/** Закрыть доступ законному представителю: связь удаляется, аккаунт родителя остаётся. */
export async function revokeGuardian(ctx: AuthContext, childId: string, guardianId: string) {
  const child = await getAccessibleChild(ctx, childId);
  const link = await prisma.childGuardian.findFirst({
    where: { id: guardianId, childId: child.id },
    select: { id: true, relation: true, userId: true },
  });
  if (!link) throw new FamilyError("guardianGone");
  const res = await prisma.childGuardian.deleteMany({ where: { id: link.id, childId: child.id } });
  if (res.count === 0) throw new FamilyError("guardianGone");
  await logAudit(ctx, "parent.revoke", {
    childId: child.id,
    payload: { kind: "guardian", relation: link.relation, userId: link.userId },
  });
}

/* ───────────────────────── Приглашение по ссылке ───────────────────────── */

export type InviteLookup =
  | {
      state: "valid";
      inviteId: string;
      childId: string;
      childFirstName: string;
      centerName: string;
      relation: string;
      expiresAt: Date;
      isDemo: boolean;
    }
  | { state: "used"; childId: string; acceptedByUserId: string | null }
  /** Согласие отозвано: новых законных представителей не подключаем, пока обработка остановлена. */
  | { state: "stopped" }
  | { state: "expired" }
  | { state: "invalid" };

/** Состояние ссылки. Для недействительной ссылки — ничего о ребёнке и центре. */
export async function lookupInvite(token: string, now = new Date()): Promise<InviteLookup> {
  if (!isInviteToken(token)) return { state: "invalid" };
  const invite = await prisma.parentInvite.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      childId: true,
      relation: true,
      expiresAt: true,
      acceptedAt: true,
      acceptedByUserId: true,
      revokedAt: true,
      child: { select: { displayName: true, status: true, organization: { select: { name: true, isDemo: true } } } },
    },
  });
  if (!invite || invite.revokedAt) return { state: "invalid" };
  if (invite.acceptedAt) return { state: "used", childId: invite.childId, acceptedByUserId: invite.acceptedByUserId };
  if (invite.expiresAt <= now) return { state: "expired" };
  if (invite.child.status === "stopped") return { state: "stopped" };
  return {
    state: "valid",
    inviteId: invite.id,
    childId: invite.childId,
    childFirstName: firstName(invite.child.displayName),
    centerName: invite.child.organization.name,
    relation: invite.relation,
    expiresAt: invite.expiresAt,
    isDemo: invite.child.organization.isDemo,
  };
}

/** Пользователь уже законный представитель этого ребёнка? */
export async function isGuardianOf(userId: string, childId: string): Promise<boolean> {
  const link = await prisma.childGuardian.findUnique({
    where: { childId_userId: { childId, userId } },
    select: { id: true },
  });
  return !!link;
}

/**
 * Принять приглашение: ссылка помечается использованной и связывает пользователя с ребёнком (если связи ещё нет).
 * Всё — одной транзакцией; ссылку нельзя принять дважды. Повторное открытие своей же принятой ссылки — не ошибка,
 * если доступ не закрыли.
 */
export async function acceptParentInvite(
  token: string,
  user: { id: string },
  opts: { newAccount: boolean },
  now = new Date(),
): Promise<{ childId: string }> {
  if (!isInviteToken(token)) throw new FamilyError("inviteGone");
  const tokenHash = hashToken(token);
  const result = await prisma.$transaction(async (tx) => {
    const invite = await tx.parentInvite.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        childId: true,
        organizationId: true,
        relation: true,
        expiresAt: true,
        acceptedAt: true,
        acceptedByUserId: true,
        revokedAt: true,
      },
    });
    if (!invite || invite.revokedAt) throw new FamilyError("inviteGone");
    if (invite.acceptedAt) {
      const still = invite.acceptedByUserId === user.id
        ? await tx.childGuardian.findUnique({ where: { childId_userId: { childId: invite.childId, userId: user.id } }, select: { id: true } })
        : null;
      if (still) return { invite, repeat: true, already: true };
      throw new FamilyError("inviteUsed");
    }
    if (invite.expiresAt <= now) throw new FamilyError("inviteExpired");
    // Пока согласие отозвано, новых законных представителей не подключаем (новая обработка данных ребёнка).
    const child = await tx.child.findUnique({ where: { id: invite.childId }, select: { status: true } });
    if (!child) throw new FamilyError("inviteGone");
    if (child.status === "stopped") throw new FamilyError("stopped");
    const claimed = await tx.parentInvite.updateMany({
      where: { id: invite.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { acceptedAt: now, acceptedByUserId: user.id },
    });
    if (claimed.count !== 1) throw new FamilyError("inviteGone");
    const existing = await tx.childGuardian.findUnique({
      where: { childId_userId: { childId: invite.childId, userId: user.id } },
      select: { id: true },
    });
    if (!existing) {
      await tx.childGuardian.create({ data: { childId: invite.childId, userId: user.id, relation: invite.relation } });
    }
    return { invite, repeat: false, already: !!existing };
  });

  if (!result.repeat) {
    await logAuditFor({ organizationId: result.invite.organizationId, actorId: user.id }, "parent.accept", {
      childId: result.invite.childId,
      payload: {
        inviteId: result.invite.id,
        relation: result.invite.relation,
        newAccount: opts.newAccount,
        alreadyGuardian: result.already,
      },
    });
  }
  return { childId: result.invite.childId };
}

/* ───────────────────────── Родитель: доступ к страницам ───────────────────────── */

/**
 * Для страниц кабинета родителя (кроме /parent): как requireParent, но вошедший без доступа к детям
 * (доступ закрыли, данные удалили) уходит на /parent с объяснением — а не на страницу входа по кругу.
 */
export async function requireParentPage(): Promise<ParentContext> {
  if (!(await getParentContext()) && !(await getAuthContext())) {
    const session = await auth.api.getSession({ headers: await headers() });
    if (session) redirect("/parent");
  }
  return requireParent();
}

/** Запись ребёнка для кабинета родителя (после getGuardedChild). */
export async function getGuardedChildRow(guarded: GuardedChild) {
  const child = await prisma.child.findFirst({
    where: { id: guarded.childId, organizationId: guarded.organizationId },
    select: {
      id: true,
      organizationId: true,
      specialistId: true,
      displayName: true,
      coach: true,
      status: true,
      isDemo: true,
      birthYear: true,
      birthMonth: true,
      goals: true,
      constraints: true,
      blocked: true,
    },
  });
  if (!child) throw new FamilyError("guardianGone");
  return child;
}

/** Повторные открытия одной и той же страницы в течение 5 минут пишутся в журнал один раз. */
const VIEW_DEDUPE_MS = 5 * 60_000;

/** Журнал доступа: родитель открыл данные ребёнка (parent.view). */
export async function logParentView(ctx: ParentContext, guarded: GuardedChild, payload: Record<string, string>) {
  const recent = await prisma.auditLog.findFirst({
    where: {
      organizationId: guarded.organizationId,
      childId: guarded.childId,
      actorId: ctx.user.id,
      action: "parent.view",
      createdAt: { gte: new Date(Date.now() - VIEW_DEDUPE_MS) },
    },
    select: { id: true },
  });
  if (recent) return;
  await logAuditFor({ organizationId: guarded.organizationId, actorId: ctx.user.id }, "parent.view", {
    childId: guarded.childId,
    payload,
  });
}

/* ───────────────────────── Родитель: согласие ───────────────────────── */

/** Отзыв согласия законным представителем: обработка останавливается (child.status = "stopped"), история остаётся. */
export async function parentRevokeConsent(ctx: ParentContext, childId: string, now = new Date()) {
  const guarded = getGuardedChild(ctx, childId);
  const { revoked, stopped } = await prisma.$transaction(async (tx) => {
    const r = await tx.consent.updateMany({ where: { childId: guarded.childId, revokedAt: null }, data: { revokedAt: now } });
    const s = await tx.child.updateMany({
      where: { id: guarded.childId, organizationId: guarded.organizationId, status: "active" },
      data: { status: "stopped" },
    });
    return { revoked: r.count, stopped: s.count };
  });
  if (revoked === 0 && stopped === 0) return { changed: false };
  await logAuditFor({ organizationId: guarded.organizationId, actorId: ctx.user.id }, "consent.revoke", {
    childId: guarded.childId,
    payload: { revoked, by: "parent" },
  });
  return { changed: true };
}

const grantSchema = z.object({ processing: z.literal(true), research: z.boolean() });
export type ParentGrantInput = z.input<typeof grantSchema>;

/**
 * Согласие от законного представителя (действующая редакция CONSENT_VERSION, от имени вошедшего родителя).
 * Прежнее действующее согласие закрывается; остановленная обработка возобновляется.
 */
export async function parentGrantConsent(ctx: ParentContext, childId: string, input: ParentGrantInput, now = new Date()) {
  const parsed = grantSchema.safeParse(input);
  if (!parsed.success) throw new FamilyError("validation");
  const guarded = getGuardedChild(ctx, childId);
  const relation = relationSchema.safeParse(guarded.relation);
  const guardianName = ctx.user.name.trim().slice(0, 120) || ctx.user.email;

  const superseded = await prisma.$transaction(async (tx) => {
    const prev = await tx.consent.updateMany({ where: { childId: guarded.childId, revokedAt: null }, data: { revokedAt: now } });
    await tx.consent.create({
      data: {
        childId: guarded.childId,
        version: CONSENT_VERSION,
        guardianName,
        relation: relation.success ? relation.data : "законный представитель",
        processing: true,
        research: parsed.data.research,
        recordedById: ctx.user.id,
        grantedAt: now,
      },
    });
    await tx.child.updateMany({
      where: { id: guarded.childId, organizationId: guarded.organizationId, status: "stopped" },
      data: { status: "active" },
    });
    return prev.count;
  });
  await logAuditFor({ organizationId: guarded.organizationId, actorId: ctx.user.id }, "consent.grant", {
    childId: guarded.childId,
    payload: { version: CONSENT_VERSION, research: parsed.data.research, superseded, by: "parent" },
  });
}

/* ───────────────────────── Данные экрана «ребёнок» в кабинете родителя ───────────────────────── */

export interface ParentConsentView {
  version: string;
  guardianName: string;
  relation: string;
  research: boolean;
  grantedAt: Date;
  revokedAt: Date | null;
}

export interface ParentChildViewData {
  child: { id: string; name: string; coach: string; status: string; isDemo: boolean };
  centerName: string;
  report: ParentReport;
  /** Задания, которые центр по-прежнему разрешает делать дома (порядок назначения). */
  tasks: HomeTaskView[];
  /** Действующее согласие или (если отозвано) последнее. */
  consent: ParentConsentView | null;
  requests: DataRequestView[];
}

/**
 * Всё, что видит родитель на странице ребёнка. БЕЗ проверки доступа — вызывать только после неё:
 * кабинет родителя (requireParent + getGuardedChild), предпросмотр специалиста (getAccessibleChild).
 */
export async function loadParentChildView(
  child: {
    id: string;
    organizationId: string;
    specialistId: string | null;
    displayName: string;
    coach: string;
    status: string;
    isDemo: boolean;
    birthYear: number;
    birthMonth: number;
    goals: string[];
    constraints: string[];
    blocked: string[];
  },
  centerName: string,
  period: ReportPeriod,
  now = new Date(),
  lang: Lang = "ru",
): Promise<ParentChildViewData> {
  // Задания читаются один раз: и для карточек «Задания домой», и для раздела отчёта «Что делать дома».
  const homeTasks = listHomeTasks(child, now, lang);
  const [report, tasks, consent, requests] = await Promise.all([
    buildParentReport(child, centerName, period, lang, { now, homeTasks }),
    homeTasks,
    // Новое согласие закрывает прежние, поэтому последнее по дате — текущее (действующее или отозванное).
    prisma.consent.findFirst({
      where: { childId: child.id },
      orderBy: { grantedAt: "desc" },
      select: { version: true, guardianName: true, relation: true, research: true, grantedAt: true, revokedAt: true },
    }),
    listDataRequests(child),
  ]);
  return {
    child: { id: child.id, name: child.displayName, coach: child.coach, status: child.status, isDemo: child.isDemo },
    centerName,
    report,
    tasks: tasks.filter((task) => task.allowed),
    consent,
    requests,
  };
}
