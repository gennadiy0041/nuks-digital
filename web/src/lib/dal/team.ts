import "server-only";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { CATALOG, DEFAULT_SETTINGS, getExercise, type Exercise } from "@nuks/engine";
import type { Prisma } from "@/generated/prisma/client";
import type { AuditAction } from "@/lib/audit";
import {
  canManageMember,
  isInviteTokenFormat,
  isTeamRole,
  removalBlocker,
  roleChangeBlocker,
  type TeamRole,
} from "@/components/team/team-rules";
import type { AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

/**
 * DAL раздела руководителя центра: команда и роли, приглашения специалистов, передача ребёнка,
 * запросы семей и решение центра «можно давать домой». Только своя организация (ctx.org.id) — явно в каждом where.
 * Права проверяются здесь же (ctx.isHead + правила ролей), а не только в Server Actions.
 */

/* ───────────────────────── Ошибки и константы ───────────────────────── */

export type TeamErrorCode =
  | "validation"
  | "self"
  | "lastOwner"
  | "ownerOnly"
  | "memberNotFound"
  | "hasChildren"
  | "inviteNotFound"
  | "tooManyInvites"
  | "sameSpecialist"
  | "activeLesson"
  | "childNotFound"
  | "exerciseNotFound";

/** Ожидаемая ошибка с кодом: Server Action превращает её в понятное сообщение (team.errors.<code>). */
export class TeamError extends Error {
  readonly code: TeamErrorCode;
  readonly count?: number;
  readonly lessonId?: string;
  constructor(code: TeamErrorCode, extra: { count?: number; lessonId?: string } = {}) {
    super(code);
    this.code = code;
    this.count = extra.count;
    this.lessonId = extra.lessonId;
  }
}

/** По приглашению — только специалист или старший специалист; руководителя назначает руководитель. */
export const INVITE_ROLES = ["member", "admin"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];
export const STAFF_INVITE_TTL_DAYS = 7;
export const TITLE_MAX = 80;
/** Защита от засорения: открытых приглашений у центра не больше. */
const MAX_PENDING_INVITES = 25;
const DAY_MS = 24 * 60 * 60 * 1000;

const ROLE_ORDER: Record<TeamRole, number> = { owner: 0, admin: 1, member: 2 };

type Tx = Prisma.TransactionClient;

/** Запись журнала в той же транзакции, что и изменение (изменить без следа в журнале нельзя). */
async function auditTx(
  tx: Tx,
  who: { organizationId: string; actorId: string | null },
  action: AuditAction,
  opts: { childId?: string | null; payload?: Prisma.InputJsonValue } = {},
) {
  await tx.auditLog.create({
    data: { organizationId: who.organizationId, actorId: who.actorId, childId: opts.childId ?? null, action, payload: opts.payload },
  });
}

/** Изменения состава команды в одном центре — по очереди (иначе два руководителя могли бы разжаловать друг друга). */
async function lockTeam(tx: Tx, organizationId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`team:${organizationId}`}))`;
}

/* ───────────────────────── Команда ───────────────────────── */

export interface TeamChild {
  id: string;
  displayName: string;
  status: string;
}

export interface TeamMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: TeamRole;
  title: string | null;
  joinedAt: Date;
  isMe: boolean;
  /** Дети, которых ведёт специалист (все статусы: архив и остановленная обработка тоже требуют ведущего). */
  children: TeamChild[];
  canManage: boolean;
}

export async function listTeam(ctx: AuthContext): Promise<TeamMember[]> {
  const rows = await prisma.member.findMany({
    where: { organizationId: ctx.org.id },
    include: {
      user: { select: { name: true, email: true } },
      children: {
        where: { organizationId: ctx.org.id },
        select: { id: true, displayName: true, status: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  return rows
    .map((m) => {
      const role: TeamRole = isTeamRole(m.role) ? m.role : "member";
      return {
        id: m.id,
        userId: m.userId,
        name: m.user.name,
        email: m.user.email,
        role,
        title: m.title,
        joinedAt: m.createdAt,
        isMe: m.id === ctx.member.id,
        children: [...m.children].sort((a, b) => a.displayName.localeCompare(b.displayName, "ru")),
        canManage: canManageMember({ memberId: ctx.member.id, role: ctx.member.role }, { id: m.id, role }),
      };
    })
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name, "ru"));
}

/** Дети центра без ведущего специалиста (например, если аккаунт специалиста удалили). */
export async function countUnassignedChildren(ctx: AuthContext): Promise<number> {
  return prisma.child.count({ where: { organizationId: ctx.org.id, specialistId: null } });
}

/** Смена роли. Себя менять нельзя; руководителя меняет только руководитель; хотя бы один руководитель остаётся. */
export async function changeMemberRole(ctx: AuthContext, memberId: string, role: TeamRole) {
  if (!ctx.isHead) throw new TeamError("ownerOnly");
  if (!isTeamRole(role)) throw new TeamError("validation");
  return prisma.$transaction(async (tx) => {
    await lockTeam(tx, ctx.org.id);
    // Роль самого руководителя перечитываем под блокировкой: её могли изменить за секунду до этого.
    const me = await tx.member.findFirst({ where: { id: ctx.member.id, organizationId: ctx.org.id }, select: { role: true } });
    const target = await tx.member.findFirst({
      where: { id: memberId, organizationId: ctx.org.id },
      include: { user: { select: { name: true } } },
    });
    if (!me || !isTeamRole(me.role)) throw new TeamError("ownerOnly");
    if (!target) throw new TeamError("memberNotFound");
    const targetRole: TeamRole = isTeamRole(target.role) ? target.role : "member";
    const owners = await tx.member.count({ where: { organizationId: ctx.org.id, role: "owner" } });
    const blocker = roleChangeBlocker({ memberId: ctx.member.id, role: me.role }, { id: target.id, role: targetRole }, role, owners);
    if (blocker) throw new TeamError(blocker);
    if (targetRole === role) return { name: target.user.name, role, changed: false };
    await tx.member.update({ where: { id: target.id }, data: { role } });
    await auditTx(tx, { organizationId: ctx.org.id, actorId: ctx.user.id }, "staff.role", {
      payload: { memberId: target.id, name: target.user.name, from: targetRole, to: role },
    });
    return { name: target.user.name, role, changed: true };
  });
}

/**
 * Убрать специалиста из команды. Только после передачи всех его детей (иначе они остались бы без ведущего).
 * Занятия, которые он провёл, и журнал остаются; его настройки в этом центре удаляются, сессии теряют этот центр.
 */
export async function removeMember(ctx: AuthContext, memberId: string) {
  if (!ctx.isHead) throw new TeamError("ownerOnly");
  return prisma.$transaction(async (tx) => {
    await lockTeam(tx, ctx.org.id);
    const me = await tx.member.findFirst({ where: { id: ctx.member.id, organizationId: ctx.org.id }, select: { role: true } });
    const target = await tx.member.findFirst({
      where: { id: memberId, organizationId: ctx.org.id },
      include: { user: { select: { name: true } } },
    });
    if (!me || !isTeamRole(me.role)) throw new TeamError("ownerOnly");
    if (!target) throw new TeamError("memberNotFound");
    const [owners, led] = await Promise.all([
      tx.member.count({ where: { organizationId: ctx.org.id, role: "owner" } }),
      tx.child.count({ where: { organizationId: ctx.org.id, specialistId: target.id } }),
    ]);
    const targetRole: TeamRole = isTeamRole(target.role) ? target.role : "member";
    const blocker = removalBlocker({ memberId: ctx.member.id, role: me.role }, { id: target.id, role: targetRole }, owners, led);
    if (blocker) throw new TeamError(blocker, { count: led });

    await tx.member.delete({ where: { id: target.id } });
    await tx.specialistSettings.deleteMany({ where: { userId: target.userId, organizationId: ctx.org.id } });
    await tx.session.updateMany({
      where: { userId: target.userId, activeOrganizationId: ctx.org.id },
      data: { activeOrganizationId: null },
    });
    await auditTx(tx, { organizationId: ctx.org.id, actorId: ctx.user.id }, "staff.remove", {
      payload: { memberId: target.id, userId: target.userId, name: target.user.name, role: target.role, title: target.title },
    });
    return { name: target.user.name };
  });
}

/* ───────────────────────── Приглашения специалистов ───────────────────────── */

/** Токен — 32 случайных байта (base64url, 43 символа); в БД — только sha256 (ссылку нельзя восстановить из базы). */
function newInviteToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashInviteToken(token) };
}

function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createStaffInvite(
  ctx: AuthContext,
  input: { role: InviteRole; title: string | null },
  now = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  if (!ctx.isHead) throw new TeamError("ownerOnly");
  const pending = await prisma.staffInvite.count({
    where: { organizationId: ctx.org.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
  });
  if (pending >= MAX_PENDING_INVITES) throw new TeamError("tooManyInvites");
  const { token, tokenHash } = newInviteToken();
  const invite = await prisma.staffInvite.create({
    data: {
      organizationId: ctx.org.id,
      role: input.role,
      title: input.title,
      tokenHash,
      createdById: ctx.user.id,
      expiresAt: new Date(now.getTime() + STAFF_INVITE_TTL_DAYS * DAY_MS),
    },
  });
  await prisma.auditLog.create({
    data: {
      organizationId: ctx.org.id,
      actorId: ctx.user.id,
      action: "staff.invite" satisfies AuditAction,
      payload: { inviteId: invite.id, role: input.role, title: input.title },
    },
  });
  return { token, expiresAt: invite.expiresAt };
}

export interface PendingInvite {
  id: string;
  role: InviteRole;
  title: string | null;
  createdAt: Date;
  expiresAt: Date;
  createdByName: string | null;
}

export async function listPendingInvites(ctx: AuthContext, now = new Date()): Promise<PendingInvite[]> {
  const rows = await prisma.staffInvite.findMany({
    where: { organizationId: ctx.org.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  const names = await userNames(rows.map((r) => r.createdById));
  return rows.map((r) => ({
    id: r.id,
    role: r.role === "admin" ? "admin" : "member",
    title: r.title,
    createdAt: r.createdAt,
    expiresAt: r.expiresAt,
    createdByName: names.get(r.createdById) ?? null,
  }));
}

export async function revokeStaffInvite(ctx: AuthContext, inviteId: string, now = new Date()) {
  if (!ctx.isHead) throw new TeamError("ownerOnly");
  const res = await prisma.staffInvite.updateMany({
    where: { id: inviteId, organizationId: ctx.org.id, acceptedAt: null, revokedAt: null },
    data: { revokedAt: now },
  });
  if (res.count === 0) throw new TeamError("inviteNotFound");
  // Отдельного действия «отзыв» в журнале нет: то же staff.invite с пометкой revoked.
  await prisma.auditLog.create({
    data: { organizationId: ctx.org.id, actorId: ctx.user.id, action: "staff.invite" satisfies AuditAction, payload: { inviteId, revoked: true } },
  });
}

/** Приглашение по токену из ссылки — как есть (валидность проверяет вызывающий). */
export async function findStaffInvite(token: string) {
  if (!isInviteTokenFormat(token)) return null;
  return prisma.staffInvite.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { organization: { select: { id: true, name: true, city: true, kind: true, isDemo: true, demoExpiresAt: true } } },
  });
}

export type StaffInviteRow = NonNullable<Awaited<ReturnType<typeof findStaffInvite>>>;

/** Приглашение действует: не принято, не отозвано, срок не истёк, демо-песочница ещё жива. */
export function isInviteUsable(invite: StaffInviteRow, now = new Date()): boolean {
  if (invite.acceptedAt || invite.revokedAt || invite.expiresAt <= now) return false;
  const org = invite.organization;
  return !(org.isDemo && org.demoExpiresAt && org.demoExpiresAt <= now);
}

/** Случайный 4-значный код выхода из детского режима (без очевидных «1234», «0000» и т. п.) — как при регистрации. */
function randomExitPin(): string {
  const weak = new Set(["1234", "0000", "1111", "4321", "1212", "2580"]);
  let pin = "1234";
  while (weak.has(pin)) pin = String(randomInt(0, 10_000)).padStart(4, "0");
  return pin;
}

/**
 * Принять приглашение: атомарно отмечает его использованным, создаёт участника команды с ролью и должностью
 * из приглашения (должность можно уточнить), настройки специалиста со своим кодом выхода и запись staff.join.
 * Уже состоящий в команде пользователь приглашение не расходует. Неактуальное приглашение → TeamError("inviteNotFound").
 */
export async function acceptStaffInvite(
  token: string,
  userId: string,
  opts: { title?: string | null; newAccount?: boolean } = {},
  now = new Date(),
): Promise<{ organizationId: string; alreadyMember: boolean }> {
  if (!isInviteTokenFormat(token)) throw new TeamError("inviteNotFound");
  const tokenHash = hashInviteToken(token);
  return prisma.$transaction(async (tx) => {
    const invite = await tx.staffInvite.findUnique({
      where: { tokenHash },
      include: { organization: { select: { isDemo: true, demoExpiresAt: true } } },
    });
    if (!invite) throw new TeamError("inviteNotFound");
    await lockTeam(tx, invite.organizationId);
    const existing = await tx.member.findFirst({ where: { organizationId: invite.organizationId, userId }, select: { id: true } });
    if (existing) return { organizationId: invite.organizationId, alreadyMember: true };
    const org = invite.organization;
    if (org.isDemo && org.demoExpiresAt && org.demoExpiresAt <= now) throw new TeamError("inviteNotFound");

    const claimed = await tx.staffInvite.updateMany({
      where: { id: invite.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { acceptedAt: now, acceptedByUserId: userId },
    });
    if (claimed.count === 0) throw new TeamError("inviteNotFound");

    const role: InviteRole = invite.role === "admin" ? "admin" : "member";
    const title = (opts.title?.trim() || invite.title?.trim() || null)?.slice(0, TITLE_MAX) ?? null;
    const memberId = randomUUID();
    await tx.member.create({ data: { id: memberId, organizationId: invite.organizationId, userId, role, title } });
    const existingSettings = await tx.specialistSettings.findUnique({
      where: { userId_organizationId: { userId, organizationId: invite.organizationId } },
      select: { id: true },
    });
    if (!existingSettings) {
      await tx.specialistSettings.create({
        data: {
          userId,
          organizationId: invite.organizationId,
          weights: { ...DEFAULT_SETTINGS.weights },
          target: DEFAULT_SETTINGS.target,
          sessionMin: DEFAULT_SETTINGS.sessionMin,
          gamification: DEFAULT_SETTINGS.gamification,
          showScores: DEFAULT_SETTINGS.showScores,
          kidExitPin: randomExitPin(),
        },
      });
    }
    await auditTx(tx, { organizationId: invite.organizationId, actorId: userId }, "staff.join", {
      payload: { inviteId: invite.id, memberId, role, title, newAccount: opts.newAccount === true },
    });
    return { organizationId: invite.organizationId, alreadyMember: false };
  });
}

/** Сделать центр активным в сессии (после вступления в команду кабинет открывается в нём). */
export async function setActiveOrganization(session: { id?: string; token?: string }, userId: string, organizationId: string) {
  const member = await prisma.member.findFirst({ where: { organizationId, userId }, select: { id: true } });
  if (!member) return;
  if (session.id) {
    await prisma.session.updateMany({ where: { id: session.id, userId }, data: { activeOrganizationId: organizationId } });
  } else if (session.token) {
    await prisma.session.updateMany({ where: { token: session.token, userId }, data: { activeOrganizationId: organizationId } });
  }
}

/** Аккаунт, созданный по приглашению демо-центра, — тоже демо: удалится суточной очисткой вместе с песочницей. */
export async function markUserDemo(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { isDemo: true } });
}

/** Откат регистрации по приглашению, если вступить не удалось (иначе остался бы аккаунт без центра). */
export async function deleteUserWithoutMemberships(userId: string) {
  const memberships = await prisma.member.count({ where: { userId } });
  const guardian = await prisma.childGuardian.count({ where: { userId } });
  if (memberships === 0 && guardian === 0) await prisma.user.delete({ where: { id: userId } }).catch(() => {});
}

export async function isMemberOf(userId: string, organizationId: string): Promise<boolean> {
  return (await prisma.member.count({ where: { userId, organizationId } })) > 0;
}

/** Есть ли у пользователя кабинет специалиста (членство хотя бы в одном центре). */
export async function isMemberOfAny(userId: string): Promise<boolean> {
  return (await prisma.member.count({ where: { userId } })) > 0;
}

/* ───────────────────────── Передача ребёнка ───────────────────────── */

export interface TransferChildOption {
  id: string;
  displayName: string;
  status: string;
  specialistId: string | null;
  specialistName: string | null;
}

export async function listTransferChildren(ctx: AuthContext): Promise<TransferChildOption[]> {
  const rows = await prisma.child.findMany({
    where: { organizationId: ctx.org.id },
    select: {
      id: true,
      displayName: true,
      status: true,
      specialistId: true,
      specialist: { select: { user: { select: { name: true } } } },
    },
  });
  const order: Record<string, number> = { active: 0, stopped: 1, archived: 2 };
  return rows
    .map((c) => ({
      id: c.id,
      displayName: c.displayName,
      status: c.status,
      specialistId: c.specialistId,
      specialistName: c.specialist?.user.name ?? null,
    }))
    .sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3) || a.displayName.localeCompare(b.displayName, "ru"));
}

/**
 * Передача ребёнка другому специалисту центра: меняется ведущий (child.specialistId), вся история остаётся при ребёнке.
 * Прошлые занятия сохраняют, кто их провёл; ещё не начатые (черновик и запланированные) переходят новому специалисту —
 * он их и проведёт (его код выхода из детского режима, его настройки). Пока идёт занятие, передавать нельзя:
 * специалист, который его ведёт, потерял бы к нему доступ.
 */
export async function transferChild(ctx: AuthContext, childId: string, toMemberId: string) {
  if (!ctx.isHead) throw new TeamError("ownerOnly");
  return prisma.$transaction(async (tx) => {
    // Та же блокировка, что при составлении плана ребёнка (lib/dal/lessons.ts): черновик не появится посреди передачи.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${childId}))`;
    const child = await tx.child.findFirst({
      where: { id: childId, organizationId: ctx.org.id },
      select: { id: true, displayName: true, specialistId: true, specialist: { select: { user: { select: { name: true } } } } },
    });
    if (!child) throw new TeamError("childNotFound");
    const to = await tx.member.findFirst({
      where: { id: toMemberId, organizationId: ctx.org.id },
      select: { id: true, userId: true, user: { select: { name: true } } },
    });
    if (!to) throw new TeamError("memberNotFound");
    if (child.specialistId === to.id) throw new TeamError("sameSpecialist");
    const active = await tx.lesson.findFirst({ where: { childId: child.id, status: "active" }, select: { id: true } });
    if (active) throw new TeamError("activeLesson", { lessonId: active.id });

    await tx.child.update({ where: { id: child.id, organizationId: ctx.org.id }, data: { specialistId: to.id } });
    const moved = await tx.lesson.updateMany({
      where: { childId: child.id, status: { in: ["draft", "planned"] } },
      data: { specialistUserId: to.userId },
    });
    await auditTx(tx, { organizationId: ctx.org.id, actorId: ctx.user.id }, "child.transfer", {
      childId: child.id,
      payload: {
        from: child.specialistId,
        to: to.id,
        fromName: child.specialist?.user.name ?? null,
        toName: to.user.name,
        lessonsMoved: moved.count,
      },
    });
    return { childId: child.id, childName: child.displayName, toName: to.user.name, lessonsMoved: moved.count };
  });
}

/** Ведущий специалист ребёнка (имя) — для ссылки «Передать другому специалисту» в профиле. Только своя организация. */
export async function getChildLeadName(ctx: AuthContext, childId: string): Promise<string | null> {
  const child = await prisma.child.findFirst({
    where: { id: childId, organizationId: ctx.org.id },
    select: { specialist: { select: { user: { select: { name: true } } } } },
  });
  return child?.specialist?.user.name ?? null;
}

export interface TransferHistoryItem {
  id: string;
  at: Date;
  childId: string | null;
  childName: string | null;
  fromName: string | null;
  toName: string | null;
  actorName: string | null;
}

function payloadString(payload: unknown, key: string): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const v = (payload as Record<string, unknown>)[key];
  return typeof v === "string" && v.trim() ? v : null;
}

export async function recentTransfers(ctx: AuthContext, limit = 8): Promise<TransferHistoryItem[]> {
  const rows = await prisma.auditLog.findMany({
    where: { organizationId: ctx.org.id, action: "child.transfer" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
  });
  const childIds = [...new Set(rows.map((r) => r.childId).filter((x): x is string => !!x))];
  const [children, names] = await Promise.all([
    childIds.length
      ? prisma.child.findMany({ where: { id: { in: childIds }, organizationId: ctx.org.id }, select: { id: true, displayName: true } })
      : Promise.resolve([]),
    userNames(rows.map((r) => r.actorId).filter((x): x is string => !!x)),
  ]);
  const childName = new Map(children.map((c) => [c.id, c.displayName]));
  return rows.map((r) => ({
    id: r.id,
    at: r.createdAt,
    childId: r.childId && childName.has(r.childId) ? r.childId : null,
    childName: r.childId ? (childName.get(r.childId) ?? null) : null,
    fromName: payloadString(r.payload, "fromName"),
    toName: payloadString(r.payload, "toName"),
    actorName: r.actorId ? (names.get(r.actorId) ?? null) : null,
  }));
}

/* ───────────────────────── Запросы семей ───────────────────────── */

export interface OpenDataRequest {
  id: string;
  type: "export" | "delete";
  createdAt: Date;
  comment: string | null;
  child: { id: string; displayName: string };
  requester: { name: string | null; relation: string | null };
}

/** Открытые запросы законных представителей на выгрузку или удаление данных — по всему центру, старые первыми. */
export async function listOpenDataRequests(ctx: AuthContext): Promise<OpenDataRequest[]> {
  if (!ctx.isHead) return [];
  const rows = await prisma.dataRequest.findMany({
    where: { organizationId: ctx.org.id, status: "open", child: { organizationId: ctx.org.id } },
    include: { child: { select: { id: true, displayName: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (rows.length === 0) return [];
  const [names, links] = await Promise.all([
    userNames(rows.map((r) => r.requestedByUserId)),
    prisma.childGuardian.findMany({
      where: { childId: { in: rows.map((r) => r.childId) }, userId: { in: rows.map((r) => r.requestedByUserId) } },
      select: { childId: true, userId: true, relation: true },
    }),
  ]);
  const relation = new Map(links.map((l) => [`${l.childId}:${l.userId}`, l.relation]));
  return rows.map((r) => ({
    id: r.id,
    type: r.type === "delete" ? "delete" : "export",
    createdAt: r.createdAt,
    comment: r.comment,
    child: r.child,
    requester: {
      name: names.get(r.requestedByUserId) ?? null,
      relation: relation.get(`${r.childId}:${r.requestedByUserId}`) ?? null,
    },
  }));
}

/* ───────────────────────── Упражнения для дома ───────────────────────── */

/** Все упражнения каталога, кроме ручной техники (КС не цифруется и домой не выдаётся). */
export const HOME_CANDIDATES: readonly Exercise[] = CATALOG.filter((ex) => !ex.manual);

export interface HomeSafeState {
  exerciseId: string;
  homeSafe: boolean;
  updatedAt: Date | null;
  updatedByName: string | null;
  activeTasks: number;
}

export async function listHomeSafeSettings(ctx: AuthContext): Promise<Map<string, HomeSafeState>> {
  const [settings, tasks] = await Promise.all([
    prisma.orgExerciseSetting.findMany({ where: { organizationId: ctx.org.id } }),
    prisma.homeTask.groupBy({
      by: ["exerciseId"],
      where: { active: true, child: { organizationId: ctx.org.id } },
      _count: { _all: true },
    }),
  ]);
  const names = await userNames(settings.map((s) => s.updatedByUserId).filter((x): x is string => !!x));
  const byId = new Map(settings.map((s) => [s.exerciseId, s]));
  const taskCount = new Map(tasks.map((t) => [t.exerciseId, t._count._all]));
  return new Map(
    HOME_CANDIDATES.map((ex) => {
      const s = byId.get(ex.id);
      return [
        ex.id,
        {
          exerciseId: ex.id,
          homeSafe: s?.homeSafe ?? false,
          updatedAt: s?.updatedAt ?? null,
          updatedByName: s?.updatedByUserId ? (names.get(s.updatedByUserId) ?? null) : null,
          activeTasks: taskCount.get(ex.id) ?? 0,
        },
      ];
    }),
  );
}

/**
 * Решение центра «можно давать домой». Снятие разрешения снимает и действующие задания домой с этим упражнением
 * (семья перестаёт их видеть; отметки «сделали» остаются в истории) — по записи homework.remove на каждого ребёнка.
 */
export async function setExerciseHomeSafe(ctx: AuthContext, exerciseId: string, homeSafe: boolean) {
  if (!ctx.isHead) throw new TeamError("ownerOnly");
  const ex = getExercise(exerciseId);
  if (!ex || ex.manual) throw new TeamError("exerciseNotFound");
  return prisma.$transaction(async (tx) => {
    await tx.orgExerciseSetting.upsert({
      where: { organizationId_exerciseId: { organizationId: ctx.org.id, exerciseId: ex.id } },
      create: { organizationId: ctx.org.id, exerciseId: ex.id, homeSafe, updatedByUserId: ctx.user.id },
      update: { homeSafe, updatedByUserId: ctx.user.id },
    });
    const who = { organizationId: ctx.org.id, actorId: ctx.user.id };
    let deactivated = 0;
    if (!homeSafe) {
      const tasks = await tx.homeTask.findMany({
        where: { exerciseId: ex.id, active: true, child: { organizationId: ctx.org.id } },
        select: { id: true, childId: true },
      });
      if (tasks.length > 0) {
        await tx.homeTask.updateMany({ where: { id: { in: tasks.map((t) => t.id) } }, data: { active: false } });
        deactivated = tasks.length;
        for (const task of tasks) {
          await auditTx(tx, who, "homework.remove", {
            childId: task.childId,
            // Причина — служебная пометка (не reason: журнал показывает reason как текст специалиста).
            payload: { taskId: task.id, exerciseId: ex.id, cause: "homeSafe.off" },
          });
        }
      }
    }
    await auditTx(tx, who, "exercise.homeSafe", { payload: { exerciseId: ex.id, homeSafe, tasksDeactivated: deactivated } });
    return { deactivated };
  });
}

/* ───────────────────────── Общее ───────────────────────── */

/** Имена пользователей по id (создатель приглашения, кто передал ребёнка, кто изменил настройку). */
async function userNames(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const users = await prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } });
  return new Map(users.map((u) => [u.id, u.name]));
}
