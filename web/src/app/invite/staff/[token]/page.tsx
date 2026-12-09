import { headers } from "next/headers";
import Link from "next/link";
import { ArrowRight, Building2, CalendarClock, Info, LogOut } from "lucide-react";
import { AuthShell } from "@/components/marketing/auth-shell";
import { buttonPrimary, buttonSecondary } from "@/components/marketing/ui";
import { getTeamT, type TeamT } from "@/components/team/intl";
import { JoinAuthForms, JoinSignedInForm } from "@/components/team/staff-invite-forms";
import type { Locale } from "@/i18n/config";
import { getAppLocale } from "@/i18n/locale";
import { auth } from "@/lib/auth";
import { findStaffInvite, isInviteUsable, isMemberOf, type StaffInviteRow } from "@/lib/dal/team";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { openInvitedCabinetAction, signOutForInviteAction } from "./actions";

/**
 * Приглашение специалиста в команду центра (ссылка от руководителя, 7 дней, один раз).
 * Вошедший → «Присоединиться»; не вошедший → регистрация или вход прямо здесь → /app.
 * Неверная, просроченная, использованная или отозванная ссылка → одно и то же спокойное сообщение (ничего не раскрываем).
 */
export default async function StaffInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [t, tt, locale] = await Promise.all([getTeamT("join"), getTeamT(), getAppLocale()]);
  const now = new Date();
  const [invite, session] = await Promise.all([
    findStaffInvite(token),
    auth.api.getSession({ headers: await headers() }).catch(() => null),
  ]);

  // Уже в команде этого центра (например, открыл ссылку второй раз) — не важно, действует ли ещё приглашение.
  if (invite && session && (await isMemberOf(session.user.id, invite.organizationId))) {
    return (
      <AuthShell coach="bear" title={t("alreadyTitle")} subtitle={t("alreadyText", { org: invite.organization.name })}>
        <form action={openInvitedCabinetAction}>
          <input type="hidden" name="token" value={token} />
          <button type="submit" className={cn(buttonPrimary, "w-full")} data-testid="staff-invite-open-cabinet">
            {t("toCabinet")}
            <ArrowRight className="size-5" aria-hidden />
          </button>
        </form>
      </AuthShell>
    );
  }

  if (!invite || !isInviteUsable(invite, now)) {
    return (
      <AuthShell coach="owl" title={t("invalidTitle")} subtitle={t("invalidText")}>
        <div data-testid="staff-invite-invalid">
          <Link href="/" className={cn(buttonSecondary, "w-full")}>
            {t("toHome")}
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell coach="fox" width="lg" title={t("title")} subtitle={t("lead")}>
      <div className="space-y-6">
        <InviteSummary invite={invite} t={t} tt={tt} now={now} locale={locale} />

        {session ? (
          <div className="space-y-4">
            <p className="text-[15px]">{t("signedInAs", { name: session.user.name, email: session.user.email })}</p>
            <JoinSignedInForm token={token} />
            <form action={signOutForInviteAction} className="flex flex-wrap items-center justify-center gap-x-2 text-[15px]">
              <input type="hidden" name="token" value={token} />
              <span className="text-muted-foreground">{t("notYou")}</span>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-[#8f4430] underline decoration-[#8f4430]/40 underline-offset-4 hover:decoration-[#8f4430]"
              >
                <LogOut className="size-4" aria-hidden />
                {t("switchAccount")}
              </button>
            </form>
          </div>
        ) : (
          <JoinAuthForms token={token} defaultTitle={invite.title ?? ""} />
        )}
      </div>
    </AuthShell>
  );
}

/** Центр, роль, должность и срок приглашения. */
function InviteSummary({
  invite,
  t,
  tt,
  now,
  locale,
}: {
  invite: StaffInviteRow;
  t: TeamT;
  tt: TeamT;
  now: Date;
  locale: Locale;
}) {
  const role = invite.role === "admin" ? "admin" : "member";
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 rounded-2xl border bg-secondary/40 p-4" data-testid="staff-invite-summary">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-peach text-[#8f4430]" aria-hidden>
          <Building2 className="size-5" />
        </span>
        <div className="min-w-0 space-y-1.5">
          <p className="font-display text-lg font-bold leading-snug">{invite.organization.name}</p>
          {invite.organization.city && !invite.organization.name.includes(invite.organization.city) && (
            <p className="text-sm text-muted-foreground">{invite.organization.city}</p>
          )}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[15px]">
            <dt className="text-muted-foreground">{t("role")}</dt>
            <dd className="font-semibold">{tt(`roleTitles.${role}`)}</dd>
            {invite.title && (
              <>
                <dt className="text-muted-foreground">{t("position")}</dt>
                <dd className="font-semibold">{invite.title}</dd>
              </>
            )}
          </dl>
          <p className="text-sm text-muted-foreground">{t(`roleExplain.${role}`)}</p>
        </div>
      </div>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <CalendarClock className="size-4 shrink-0" aria-hidden />
        {t("expires", { date: formatDate(invite.expiresAt, { locale, now }) })}
      </p>
      {invite.organization.isDemo && (
        <p className="flex items-start gap-2 rounded-xl bg-warning-soft px-3.5 py-2.5 text-sm text-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          {t("demoNote")}
        </p>
      )}
    </div>
  );
}
