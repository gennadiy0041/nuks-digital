import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Clock3, Compass, MonitorSmartphone, UsersRound } from "lucide-react";
import { DEMO_CHILDREN, type CoachKey } from "@nuks/engine";
import { CoachImage } from "@/components/coach-image";
import { Container, Eyebrow, IconBadge, textLink } from "@/components/marketing/ui";
import { getAppLocale } from "@/i18n/locale";
import { getAuthContext } from "@/lib/auth/context";
import { formatAgeText } from "@/lib/format";
import { DemoButton } from "./demo-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.meta");
  return { title: t("demoTitle"), description: t("demoDescription"), alternates: { canonical: "/demo" } };
}

/** Тренеры демо-детей — как в lib/demo-seed.ts (любимый тренер в детском режиме). */
const DEMO_COACH: Record<string, CoachKey> = { amir: "bear", alina: "owl", daniyal: "rabbit" };

const POINTS = [
  { key: "sandbox", icon: UsersRound },
  { key: "tour", icon: Compass },
  { key: "expires", icon: Clock3 },
  { key: "install", icon: MonitorSmartphone },
] as const;

/** Вход в демо: объясняем песочницу и даём одну главную кнопку. Логика — ./actions.ts (createDemoAccount). */
export default async function DemoPage() {
  const [t, locale] = await Promise.all([getTranslations("marketing.demo"), getAppLocale()]);
  const now = new Date();
  const ctx = await getAuthContext().catch(() => null);
  const children = DEMO_CHILDREN.map((c) => {
    const [year, month] = c.birth.split("-").map(Number) as [number, number];
    return {
      id: c.id,
      name: c.name,
      age: formatAgeText(year, month, now, locale),
      status: c.sessionDaysAgo.length > 0 ? t("childSessions", { count: c.sessionDaysAgo.length }) : t("childAssessed"),
      coach: DEMO_COACH[c.id] ?? "bear",
    };
  });

  return (
    <div className="felt bg-peach-soft">
      <Container className="py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <Eyebrow>{t("eyebrow")}</Eyebrow>
          <h1 className="mt-3 font-display text-[1.9rem] leading-[1.15] font-bold tracking-tight text-balance sm:text-[2.6rem]">
            {t("title")}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-foreground/80">{t("lead")}</p>
          <p className="mt-5 inline-flex rounded-full bg-card/80 px-4 py-1.5 text-sm font-semibold text-[#3f5875]">
            {t("badge")}
          </p>
          <div className="mx-auto mt-6 max-w-md">
            <DemoButton />
          </div>
          {ctx && (
            <p className="mx-auto mt-2 max-w-xl text-[15px] leading-snug text-muted-foreground">
              {ctx.org.isDemo ? t("alreadyIn") : t("signedInNote")}{" "}
              <Link href="/app" className={textLink}>
                {t("backToCabinet")}
              </Link>
            </p>
          )}
          {!ctx && (
            <p className="mt-2 text-[15px] text-muted-foreground">
              {t("haveAccount")}{" "}
              <Link href="/login" className={textLink}>
                {t("login")}
              </Link>
            </p>
          )}
        </div>

        <section
          aria-labelledby="demo-children-title"
          className="mx-auto mt-12 max-w-4xl rounded-[1.75rem] border border-[#ead3bd] bg-card p-5 shadow-[0_30px_60px_-40px_rgba(91,52,28,0.55)] sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="demo-children-title" className="font-display text-xl font-bold">
              {t("childrenTitle")}
            </h2>
            <span className="rounded-full border border-[#e6cf9f] bg-warning-soft px-3 py-1 text-[13px] font-semibold text-[#7a5514]">
              {t("childrenNote")}
            </span>
          </div>
          <ul className="mt-5 grid gap-3 md:grid-cols-3">
            {children.map((c) => (
              <li key={c.id} className="flex items-center gap-4 rounded-2xl bg-peach-soft/70 p-4 md:flex-col md:items-start md:gap-3">
                <span className="size-16 shrink-0 overflow-hidden rounded-full bg-peach">
                  <CoachImage coach={c.coach} variant="avatar" sizes="64px" alt="" />
                </span>
                <div>
                  <p className="font-display text-lg leading-tight font-bold">{c.name}</p>
                  <p className="text-sm text-muted-foreground">{c.age}</p>
                  <p className="mt-1.5 text-[15px] leading-snug">{c.status}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <ul className="mx-auto mt-6 grid max-w-4xl gap-3 sm:grid-cols-2">
          {POINTS.map(({ key, icon: Icon }) => (
            <li key={key} className="flex gap-4 rounded-3xl bg-card/80 p-5">
              <IconBadge className="size-11 rounded-xl [&_svg]:size-5">
                <Icon />
              </IconBadge>
              <div>
                <p className="font-display text-base leading-snug font-bold">{t(`points.${key}.title`)}</p>
                <p className="mt-1 text-[15px] leading-snug text-muted-foreground">{t(`points.${key}.text`)}</p>
              </div>
            </li>
          ))}
        </ul>

        <p className="mx-auto mt-8 max-w-3xl text-center text-sm leading-relaxed text-muted-foreground">{t("disclaimer")}</p>
      </Container>
    </div>
  );
}
