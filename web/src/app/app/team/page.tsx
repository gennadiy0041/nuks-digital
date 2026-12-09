import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileDown, FileX2, Inbox, MailPlus, TriangleAlert, Users } from "lucide-react";
import { getRelationLabels, relationLabel } from "@/components/cabinet/relation-labels";
import { quote } from "@/components/cabinet/when";
import { PersonAvatar, RoleBadge, TeamSection } from "@/components/team/bits";
import { getTeamT } from "@/components/team/intl";
import { InvitePanel } from "@/components/team/invite-panel";
import { MemberActions } from "@/components/team/member-actions";
import { RevokeInviteButton } from "@/components/team/revoke-invite-button";
import { TeamHeader } from "@/components/team/team-header";
import { inviteDaysLeft, manageableRoles } from "@/components/team/team-rules";
import { Button } from "@/components/ui/button";
import { getAppLocale } from "@/i18n/locale";
import { requireHead } from "@/lib/auth/context";
import { countUnassignedChildren, listOpenDataRequests, listPendingInvites, listTeam } from "@/lib/dal/team";
import { formatDate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTeamT("meta");
  return { title: t("team") };
}

/** «Команда центра»: специалисты и роли, приглашения, открытые запросы семей. Только руководитель и старший специалист. */
export default async function TeamPage() {
  const ctx = await requireHead();
  const [t, locale, relationLabels] = await Promise.all([getTeamT(), getAppLocale(), getRelationLabels()]);
  const now = new Date();
  const [members, invites, requests, unassigned] = await Promise.all([
    listTeam(ctx),
    listPendingInvites(ctx, now),
    listOpenDataRequests(ctx),
    countUnassignedChildren(ctx),
  ]);
  const roleOptions = manageableRoles(ctx.member.role);

  return (
    <>
      <TeamHeader area={t("area")} orgName={ctx.org.name} title={t("team.title")} description={t("team.subtitle")} />

      {(unassigned > 0 || requests.length > 0) && (
        <div className="space-y-2">
          {requests.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm">
              <Inbox className="size-4 shrink-0 text-warning" aria-hidden />
              <span className="font-medium">
                {t("requests.title")}: {requests.length}
              </span>
              <a href="#requests" className="inline-flex min-h-11 items-center gap-1 font-semibold text-[#8f4430] underline underline-offset-4">
                {t("requests.toList")}
                <ArrowRight className="size-4" aria-hidden />
              </a>
            </p>
          )}
          {unassigned > 0 && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm">
              <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden />
              <span className="font-medium">{t("team.unassigned", { count: unassigned })}</span>
              <Link href="/app/team/transfer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-[#8f4430] underline underline-offset-4">
                {t("team.unassignedAction")}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </p>
          )}
        </div>
      )}

      <TeamSection
        id="members"
        title={
          <span className="inline-flex items-center gap-2">
            <Users className="size-5 text-primary" aria-hidden />
            {t("members.title")}
          </span>
        }
        description={t("members.count", { count: members.length })}
      >
        <ul className="-mx-4 divide-y border-y sm:mx-0 sm:rounded-xl sm:border" data-testid="team-members">
          {members.map((m) => (
            <li
              key={m.id}
              data-testid="team-member"
              data-member-email={m.email}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                <PersonAvatar name={m.name} />
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold">{m.name}</span>
                    {m.isMe && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">{t("common.you")}</span>}
                  </p>
                  <p className="break-all text-sm text-muted-foreground">{m.email}</p>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <RoleBadge role={m.role} label={t(`roles.${m.role}`)} />
                    <span className={m.title ? "" : "text-muted-foreground"}>{m.title ?? t("common.noTitle")}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t("members.children", { count: m.children.length })}
                    {m.children.length > 0 && (
                      <span className="text-foreground/80">: {m.children.map((c) => c.displayName).join(", ")}</span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">{t("members.joined", { date: formatDate(m.joinedAt, { locale, now }) })}</p>
                </div>
              </div>
              {m.canManage ? (
                <MemberActions
                  member={{ id: m.id, name: m.name, role: m.role, children: m.children }}
                  roleOptions={roleOptions}
                />
              ) : m.isMe ? (
                <p className="max-w-56 text-sm text-muted-foreground sm:text-right">{t("members.selfNote")}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </TeamSection>

      <TeamSection
        id="invite"
        title={
          <span className="inline-flex items-center gap-2">
            <MailPlus className="size-5 text-primary" aria-hidden />
            {t("invite.title")}
          </span>
        }
        description={t("invite.text")}
      >
        <InvitePanel orgName={ctx.org.name} isDemo={ctx.org.isDemo} />

        <div className="mt-6 border-t pt-5">
          <h3 className="font-semibold">
            {t("pending.title")}
            {invites.length > 0 && <span className="ml-2 text-muted-foreground">{invites.length}</span>}
          </h3>
          {invites.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t("pending.empty")}</p>
          ) : (
            <>
              <ul className="mt-3 divide-y rounded-xl border" data-testid="team-pending-invites">
                {invites.map((inv) => {
                  const days = inviteDaysLeft(inv.expiresAt, now);
                  const roleLabel = t(`roleTitles.${inv.role}`);
                  return (
                    <li key={inv.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {roleLabel}
                          {inv.title && <span className="font-normal text-muted-foreground"> · {inv.title}</span>}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {t("pending.created", {
                            date: formatDate(inv.createdAt, { locale, now }),
                            name: inv.createdByName ?? t("common.unknownPerson"),
                          })}
                          {" · "}
                          {days > 1 ? t("pending.expiresIn", { days }) : t("pending.expiresSoon")}
                        </p>
                      </div>
                      <RevokeInviteButton inviteId={inv.id} label={inv.title ? `${roleLabel}, ${inv.title}` : roleLabel} />
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-sm text-muted-foreground">{t("pending.lostLink")}</p>
            </>
          )}
        </div>
      </TeamSection>

      <TeamSection
        id="requests"
        title={
          <span className="inline-flex items-center gap-2">
            <Inbox className="size-5 text-primary" aria-hidden />
            {t("requests.title")}
            {requests.length > 0 && (
              <span className="rounded-full bg-warning-soft px-2 py-0.5 text-sm font-semibold text-warning">{requests.length}</span>
            )}
          </span>
        }
        description={t("requests.text")}
      >
        {requests.length === 0 ? (
          <p className="rounded-xl bg-secondary/40 px-4 py-5 text-center text-sm text-muted-foreground">{t("requests.empty")}</p>
        ) : (
          <ul className="divide-y rounded-xl border" data-testid="team-data-requests">
            {requests.map((r) => {
              const Icon = r.type === "delete" ? FileX2 : FileDown;
              const from = r.requester.name
                ? r.requester.relation
                  ? `${r.requester.name} (${relationLabel(relationLabels, r.requester.relation)})`
                  : r.requester.name
                : t("common.unknownPerson");
              return (
                <li key={r.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-peach-soft text-primary" aria-hidden>
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {r.child.displayName} · <span className="font-medium">{t(`requests.type.${r.type}`)}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {t("requests.from", { name: from })} · {t("requests.since", { date: formatDate(r.createdAt, { locale, now }) })}
                      </p>
                      {r.comment && <p className="mt-1 text-sm">{quote(r.comment, locale)}</p>}
                    </div>
                  </div>
                  <Button asChild variant="outline" className="h-11 shrink-0 rounded-xl px-4">
                    <Link
                      href={`/app/children/${encodeURIComponent(r.child.id)}/family`}
                      aria-label={t("requests.openFor", { child: r.child.displayName })}
                    >
                      {t("requests.open")}
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </TeamSection>
    </>
  );
}
