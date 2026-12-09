import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { FileHeart, House, LinkIcon, ShieldCheck } from "lucide-react";
import { InviteAccept } from "@/components/parent/invite-accept";
import { InviteAuthForms } from "@/components/parent/invite-forms";
import { getParentT } from "@/components/parent/intl";
import { getAppLocale } from "@/i18n/locale";
import { auth } from "@/lib/auth";
import { COACHES } from "@/lib/coaches";
import { isGuardianOf, lookupInvite } from "@/lib/dal/parents";
import { formatDate } from "@/lib/format";

/** Карточка страницы приглашения со зверушкой, выглядывающей из-за верхнего края (как на страницах входа). */
async function InviteShell({ title, children }: { title: string; children: React.ReactNode }) {
  const bear = COACHES.bear;
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 pt-20 pb-12 sm:px-6 sm:pt-24">
      <div className="relative w-full">
        <div aria-hidden className="pointer-events-none absolute -top-[4.6rem] right-6 w-24 sm:right-8 sm:w-28">
          <Image
            src={bear.still}
            width={bear.width}
            height={bear.height}
            alt=""
            loading="eager"
            sizes="112px"
            draggable={false}
            className="h-auto w-full drop-shadow-[0_8px_10px_rgba(91,52,28,0.25)] select-none"
          />
        </div>
        <div className="relative rounded-[1.75rem] border border-[#ead3bd] bg-card p-6 shadow-[0_30px_60px_-36px_rgba(91,52,28,0.55)] sm:p-8">
          <h1 className="pr-16 font-display text-[1.55rem] leading-tight font-bold tracking-tight text-balance sm:pr-20 sm:text-[1.8rem]">
            {title}
          </h1>
          <div className="mt-4">{children}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * /invite/parent/<token>: приглашение законного представителя. Для действующей ссылки — только имя ребёнка и центр;
 * для недействительной, истёкшей или использованной — дружелюбное сообщение без каких-либо данных.
 */
export default async function ParentInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const now = new Date();
  const [lookup, session, t, locale] = await Promise.all([
    lookupInvite(token, now),
    auth.api.getSession({ headers: await headers() }),
    getParentT("invite"),
    getAppLocale(),
  ]);

  // Своя уже принятая ссылка (и доступ не закрыт) — просто открываем кабинет.
  if (
    lookup.state === "used" &&
    session &&
    lookup.acceptedByUserId === session.user.id &&
    (await isGuardianOf(session.user.id, lookup.childId))
  ) {
    redirect(`/parent/children/${lookup.childId}`);
  }

  if (lookup.state !== "valid") {
    const key = lookup.state === "expired" || lookup.state === "used" || lookup.state === "stopped" ? lookup.state : "invalid";
    return (
      <InviteShell title={t(`states.${key}.title`)}>
        <p className="text-[17px] leading-relaxed text-muted-foreground">{t(`states.${key}.text`)}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {session ? (
            <Link
              href="/parent"
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              {t("toParent")}
            </Link>
          ) : (
            <Link
              href="/login?next=/parent"
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              {t("login")}
            </Link>
          )}
        </div>
      </InviteShell>
    );
  }

  const benefits = [
    { icon: FileHeart, text: t("benefits.report") },
    { icon: House, text: t("benefits.home") },
    { icon: ShieldCheck, text: t("benefits.rights") },
  ];

  return (
    <InviteShell title={t("title")}>
      <p className="text-[17px] leading-relaxed">
        {t("lead", { center: lookup.centerName, child: lookup.childFirstName })}
      </p>
      <ul className="mt-4 space-y-2.5">
        {benefits.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3 text-[15px] leading-snug">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-peach-soft">
              <Icon className="size-4 text-primary" aria-hidden />
            </span>
            <span className="pt-1">{text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
        <LinkIcon className="size-4 shrink-0" aria-hidden />
        {t("validUntil", { date: formatDate(lookup.expiresAt, { locale, now }) })}
      </p>
      {lookup.isDemo && <p className="mt-2 text-sm font-medium text-muted-foreground">{t("demoNote")}</p>}

      <div className="mt-6 border-t pt-6">
        {session ? (
          <InviteAccept token={token} name={session.user.name} email={session.user.email} />
        ) : (
          <InviteAuthForms token={token} />
        )}
      </div>
      <p className="mt-6 text-sm text-muted-foreground">{t("notExpected")}</p>
    </InviteShell>
  );
}
