/**
 * Правила команды центра — чистые функции без БД (их используют DAL lib/dal/team.ts, страницы и юнит-тесты).
 * Роли: owner — руководитель, admin — старший специалист, member — специалист.
 */

export type TeamRole = "owner" | "admin" | "member";

export const TEAM_ROLES = ["owner", "admin", "member"] as const satisfies readonly TeamRole[];

export function isTeamRole(value: string): value is TeamRole {
  return (TEAM_ROLES as readonly string[]).includes(value);
}

/** Руководитель и старший специалист видят всех детей центра и управляют командой. */
export function isHeadRole(role: string): boolean {
  return role === "owner" || role === "admin";
}

/** Какие роли может назначать текущий участник: руководителя назначает только руководитель. */
export function manageableRoles(actorRole: TeamRole): TeamRole[] {
  if (actorRole === "owner") return ["owner", "admin", "member"];
  if (actorRole === "admin") return ["admin", "member"];
  return [];
}

export interface TeamActor {
  memberId: string;
  role: TeamRole;
}

export interface TeamTarget {
  id: string;
  role: TeamRole;
}

/** Можно ли показывать кнопки управления участником: не себе и не чужому руководителю (если ты не руководитель). */
export function canManageMember(actor: TeamActor, target: TeamTarget): boolean {
  if (!isHeadRole(actor.role) || target.id === actor.memberId) return false;
  return target.role !== "owner" || actor.role === "owner";
}

export type RoleChangeBlocker = "ownerOnly" | "self" | "lastOwner";

/**
 * Почему нельзя сменить роль (или null, если можно). `owners` — сколько руководителей в центре сейчас.
 * Себя менять нельзя; руководителя и назначение руководителем — только руководитель; хотя бы один руководитель остаётся.
 */
export function roleChangeBlocker(actor: TeamActor, target: TeamTarget, next: TeamRole, owners: number): RoleChangeBlocker | null {
  if (!isHeadRole(actor.role)) return "ownerOnly";
  if (target.id === actor.memberId) return "self";
  if ((target.role === "owner" || next === "owner") && actor.role !== "owner") return "ownerOnly";
  if (target.role === "owner" && next !== "owner" && owners <= 1) return "lastOwner";
  return null;
}

export type RemovalBlocker = RoleChangeBlocker | "hasChildren";

/** Почему нельзя убрать участника из команды (или null). `ledChildren` — сколько детей он ведёт (все статусы). */
export function removalBlocker(actor: TeamActor, target: TeamTarget, owners: number, ledChildren: number): RemovalBlocker | null {
  if (!isHeadRole(actor.role)) return "ownerOnly";
  if (target.id === actor.memberId) return "self";
  if (target.role === "owner" && actor.role !== "owner") return "ownerOnly";
  if (target.role === "owner" && owners <= 1) return "lastOwner";
  if (ledChildren > 0) return "hasChildren";
  return null;
}

/** Токен приглашения: 32 случайных байта в base64url — ровно 43 символа [A-Za-z0-9_-]. */
export const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function isInviteTokenFormat(token: string): boolean {
  return INVITE_TOKEN_RE.test(token);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Сколько полных или неполных суток осталось до конца срока приглашения (0 — истекло). */
export function inviteDaysLeft(expiresAt: Date, now: Date): number {
  return Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / DAY_MS));
}
