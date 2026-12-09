import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck,
  CircleCheck,
  CircleX,
  Download,
  Eye,
  Hourglass,
  Info,
  PauseCircle,
  ShieldOff,
  Trash2,
  UserRound,
} from "lucide-react";
import { revokeGuardianAction, revokeParentInviteAction, removeHomeTaskAction } from "./actions";
import { DemoBadge } from "@/components/cabinet/demo-badge";
import { EmptyState, Section } from "@/components/cabinet/ui";
import { CoachImage } from "@/components/coach-image";
import { toLang } from "@/components/lesson/format";
import { ConfirmAction } from "@/components/parent/family/confirm-action";
import { HomeworkForm } from "@/components/parent/family/homework-form";
import { InvitePanel } from "@/components/parent/family/invite-panel";
import { RequestActions } from "@/components/parent/family/request-actions";
import { getParentT, ParentIntlScope } from "@/components/parent/intl";
import { relationKey } from "@/components/parent/relation";
import { Button } from "@/components/ui/button";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { COACHES } from "@/lib/coaches";
import { listDataRequests } from "@/lib/dal/data-requests";
import { homeworkOptions, listHomeTasks } from "@/lib/dal/homework";
import { logChildView } from "@/lib/dal/lessons";
import { getFamilyAccess } from "@/lib/dal/parents";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getParentT("meta");
  return { title: t("family") };
}

function Notice({ tone = "info", children }: { tone?: "info" | "stop"; children: React.ReactNode }) {
  return (
    <p
      className={cn(
        "flex gap-2.5 rounded-xl px-4 py-3 text-sm leading-relaxed",
        tone === "stop" ? "border border-destructive/25 bg-danger-soft" : "bg-secondary/70",
      )}
    >
      {tone === "stop" ? (
        <ShieldOff className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      ) : (
        <Info className="mt-0.5 size-4 shrink-0 text-ai" aria-hidden />
      )}
      <span>{children}</span>
    </p>
  );
}

/**
 * Вкладка «Семья»: приглашение законного представителя (ссылка + QR, передаёт сам специалист), доступ родителей,
 * задания домой (только разрешённые центром упражнения), запросы родителей на выгрузку и удаление данных,
 * предпросмотр кабинета родителя. Доступ к ребёнку — getAccessibleChild (в DAL); открытие пишется в журнал.
 */
export default async function FamilyPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAuth();
  const { id } = await params;
  const now = new Date();
  const { child, guardians, invites } = await getFamilyAccess(ctx, id, now);
  const locale = await getAppLocale();
  const lang = toLang(locale);
  const date = (d: Date) => formatDate(d, { locale, now });
  const [options, tasks, requests, t, tr] = await Promise.all([
    homeworkOptions(child, now, lang),
    listHomeTasks(child, now, lang),
    listDataRequests(child, { withRequester: true }),
    getParentT("family"),
    getParentT("common.relations"),
  ]);
  await logChildView(ctx, child.id, "family");

  const blocked = child.status === "archived" ? "archived" : child.status !== "active" ? "stopped" : null;
  const relation = (value: string) => tr(relationKey(value));

  return (
    <ParentIntlScope namespaces={["common", "parent.common", "parent.family"]}>
      <div data-tour="family" className="space-y-6">
        <p className="max-w-3xl text-muted-foreground">{t("intro")}</p>

        {/* ── Родители и доступ ── */}
        <Section id="family-access" title={t("access.title")} description={t("access.description")}>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <h3 className="font-semibold">{t("access.inviteTitle")}</h3>
              {blocked ? (
                <Notice tone="stop">{blocked === "archived" ? t("access.blockedArchived") : t("access.blockedStopped")}</Notice>
              ) : (
                <InvitePanel childId={child.id} />
              )}
            </div>

            <div className="space-y-5">
              <div className="space-y-2.5">
                <h3 className="font-semibold">{t("access.guardiansTitle")}</h3>
                {guardians.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("access.guardiansEmpty")}</p>
                ) : (
                  <ul className="divide-y rounded-xl border">
                    {guardians.map((g) => (
                      <li key={g.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
                            <UserRound className="size-5" aria-hidden />
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium break-words">
                              {g.name} <span className="font-normal text-muted-foreground">· {relation(g.relation)}</span>
                            </p>
                            <p className="text-sm break-all text-muted-foreground">{g.email}</p>
                            <p className="text-sm text-muted-foreground">{t("access.since", { date: date(g.since) })}</p>
                          </div>
                        </div>
                        <ConfirmAction
                          action={revokeGuardianAction.bind(null, child.id, g.id)}
                          label={t("access.revokeAccess")}
                          title={t("access.revokeAccessTitle", { name: g.name })}
                          text={t("access.revokeAccessText", { name: g.name, child: child.displayName })}
                          confirmLabel={t("access.revokeAccessConfirm")}
                          successText={t("access.accessRevoked")}
                          icon="user"
                          testId="family-guardian-revoke"
                          ariaLabel={`${t("access.revokeAccess")}: ${g.name}`}
                          className="shrink-0 self-start"
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {invites.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="font-semibold">{t("access.pendingTitle")}</h3>
                  <ul className="divide-y rounded-xl border">
                    {invites.map((inv) => (
                      <li key={inv.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <Hourglass
                            className={cn("mt-0.5 size-5 shrink-0", inv.expired ? "text-muted-foreground" : "text-primary")}
                            aria-hidden
                          />
                          <div className="min-w-0">
                            <p className="font-medium">{t("access.pendingItem", { relation: relation(inv.relation) })}</p>
                            <p className="text-sm text-muted-foreground">
                              {t("access.createdOn", { date: date(inv.createdAt) })} ·{" "}
                              {inv.expired ? t("access.expired") : t("access.validUntil", { date: date(inv.expiresAt) })}
                            </p>
                          </div>
                        </div>
                        <ConfirmAction
                          action={revokeParentInviteAction.bind(null, child.id, inv.id)}
                          label={inv.expired ? t("access.removeInvite") : t("access.revokeInvite")}
                          title={t("access.revokeInviteTitle")}
                          text={t("access.revokeInviteText")}
                          confirmLabel={inv.expired ? t("access.removeInvite") : t("access.revokeInvite")}
                          successText={t("access.inviteRevoked")}
                          icon="unlink"
                          testId="family-invite-revoke"
                          ariaLabel={`${inv.expired ? t("access.removeInvite") : t("access.revokeInvite")}: ${t("access.pendingItem", { relation: relation(inv.relation) })}`}
                          className="shrink-0 self-start"
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </Section>

        {/* ── Задания домой ── */}
        <Section id="family-homework" title={t("homework.title")} description={t("homework.description")}>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <h3 className="font-semibold">{t("homework.assignTitle")}</h3>
              {blocked ? (
                <Notice tone="stop">
                  {blocked === "archived" ? t("homework.blockedArchived") : t("homework.blockedStopped")}
                </Notice>
              ) : options.length === 0 ? (
                <EmptyState
                  compact
                  coach="turtle"
                  title={t("homework.noneAllowed")}
                  description={ctx.isHead ? t("homework.noneAllowedHead") : t("homework.noneAllowedMember")}
                  action={
                    ctx.isHead ? (
                      <Button asChild variant="outline" className="h-11 rounded-xl px-4">
                        <Link href="/app/team">{t("homework.toTeam")}</Link>
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <HomeworkForm
                  childId={child.id}
                  options={options.map((o) => ({
                    id: o.id,
                    name: o.name,
                    coach: o.coach,
                    demo: o.demo,
                    durationMin: o.durationMin,
                    excluded: o.excluded,
                    assigned: o.assigned,
                  }))}
                />
              )}
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold">{t("homework.activeTitle")}</h3>
              {tasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("homework.activeEmpty")}</p>
              ) : (
                <ul className="space-y-3">
                  {tasks.map((task) => {
                    const coach = COACHES[task.coach];
                    const more = task.markCount - task.marks.length;
                    return (
                      <li key={task.taskId} className="space-y-3 rounded-xl border bg-background p-3.5">
                        {/* Кнопка «Убрать» справа; на узком экране переносится под название. */}
                        <div className="flex flex-wrap items-start gap-3">
                          <span className="size-11 shrink-0 overflow-hidden rounded-full" style={{ backgroundColor: coach.soft }}>
                            <CoachImage coach={task.coach} variant="avatar" sizes="44px" alt="" />
                          </span>
                          <div className="min-w-[11rem] flex-1 space-y-1">
                            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="font-medium">{task.name}</span>
                              {task.demo && <DemoBadge />}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {t("homework.assignedOn", { date: date(task.createdAt) })}
                            </p>
                            {task.note && (
                              <p className="text-sm leading-relaxed whitespace-pre-line">{t("homework.noteQuoted", { note: task.note })}</p>
                            )}
                          </div>
                          <ConfirmAction
                            action={removeHomeTaskAction.bind(null, child.id, task.taskId)}
                            label={t("homework.remove")}
                            title={t("homework.removeTitle", { name: task.name })}
                            text={t("homework.removeText")}
                            confirmLabel={t("homework.remove")}
                            successText={t("homework.removed")}
                            icon="trash"
                            testId="homework-remove"
                            ariaLabel={`${t("homework.remove")}: ${task.name}`}
                            className="shrink-0"
                          />
                        </div>

                        {!task.allowed && <Notice tone="stop">{t("homework.notAllowedNow")}</Notice>}
                        {task.allowed && task.pausedReasons.length > 0 && (
                          <p className="flex gap-2.5 rounded-xl bg-warning-soft px-4 py-3 text-sm leading-relaxed">
                            <PauseCircle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                            <span>
                              {t("homework.pausedNow")} {task.pausedReasons.join(" ")}
                            </span>
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 text-sm">
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                            <CalendarCheck className="size-4" aria-hidden />
                            {task.marks.length > 0 ? t("homework.marks") : t("homework.marksNone")}
                          </span>
                          {task.marks.map((m) => (
                            <span key={m.id} className="rounded-full bg-success-soft px-2.5 py-0.5 font-medium">
                              {date(m.at)}
                            </span>
                          ))}
                          {more > 0 && <span className="text-muted-foreground">{t("homework.marksMore", { count: more })}</span>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </Section>

        {/* ── Запросы родителей ── */}
        <Section id="family-requests" title={t("requests.title")} description={t("requests.description")}>
          {requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("requests.empty")}</p>
          ) : (
            <ul className="space-y-3">
              {requests.map((r) => {
                const open = r.status === "open";
                const canResolve = r.type === "export" || ctx.isHead;
                return (
                  <li
                    key={r.id}
                    className={cn("space-y-3 rounded-xl border p-4", open ? "border-primary/30 bg-peach-soft/40" : "bg-background")}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-3">
                        {r.type === "export" ? (
                          <Download className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                        ) : (
                          <Trash2 className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold">{t(`requests.type.${r.type}`)}</p>
                          <p className="text-sm text-muted-foreground">
                            {r.requestedBy
                              ? t("requests.from", {
                                  name: r.requestedBy.name,
                                  relation: r.requestedBy.relation ? relation(r.requestedBy.relation) : t("requests.formerGuardian"),
                                  date: date(r.createdAt),
                                })
                              : t("requests.fromUnknown", { date: date(r.createdAt) })}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
                          open ? "bg-card text-foreground ring-1 ring-primary/30" : r.status === "done" ? "bg-success-soft" : "bg-secondary",
                        )}
                      >
                        {open ? (
                          <Hourglass className="size-3.5 text-primary" aria-hidden />
                        ) : r.status === "done" ? (
                          <CircleCheck className="size-3.5 text-success" aria-hidden />
                        ) : (
                          <CircleX className="size-3.5 text-muted-foreground" aria-hidden />
                        )}
                        {open
                          ? t("requests.status.open")
                          : t(`requests.status.${r.status}`, { date: date(r.resolvedAt ?? r.createdAt) })}
                      </span>
                    </div>
                    {!open && r.comment && <p className="text-sm leading-relaxed">{t("requests.answer", { comment: r.comment })}</p>}
                    {open && (
                      <RequestActions
                        childId={child.id}
                        requestId={r.id}
                        type={r.type}
                        canResolve={canResolve}
                        context={t(`requests.type.${r.type}`)}
                      />
                    )}
                    {open && r.type === "delete" && !ctx.isHead && (
                      <p className="text-sm text-muted-foreground">{t("requests.deleteHeadOnly")}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        {/* ── Так видит родитель ── */}
        <Section id="family-preview" title={t("preview.title")} description={t("preview.description")}>
          <Button asChild variant="outline" className="h-11 rounded-xl px-4">
            <Link href={`/app/children/${child.id}/family/preview`} data-testid="family-preview-link">
              <Eye className="size-4" aria-hidden />
              {t("preview.open")}
            </Link>
          </Button>
        </Section>
      </div>
    </ParentIntlScope>
  );
}
