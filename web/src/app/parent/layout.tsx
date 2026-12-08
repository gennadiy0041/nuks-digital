import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { LocaleNote, LocaleSwitcher } from "@/components/locale-switcher";
import { getParentT, ParentIntlScope } from "@/components/parent/intl";
import { ParentFooter, ParentHeader } from "@/components/parent/shell";
import { auth } from "@/lib/auth";
import { getAuthContext } from "@/lib/auth/context";
import { getParentContext } from "@/lib/auth/parent";
import { prisma } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const [t, tc] = await Promise.all([getParentT("meta"), getTranslations("common")]);
  return {
    title: { default: t("title"), template: `%s · ${tc("appName")}` },
    robots: { index: false, follow: false },
  };
}

/**
 * Оболочка кабинета родителя. Доступ проверяет каждая страница (requireParent + getGuardedChild);
 * здесь — только шапка: дети законного представителя (выбор, если их несколько) и «Выйти».
 */
export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getParentContext();
  const [staff, session, t] = await Promise.all([
    ctx ? getAuthContext() : Promise.resolve(null),
    ctx ? Promise.resolve(null) : auth.api.getSession({ headers: await headers() }),
    getParentT("shell"),
  ]);
  const childIds = ctx?.children.map((c) => c.childId) ?? [];
  const demo =
    childIds.length > 0 &&
    (await prisma.child.count({ where: { id: { in: childIds }, isDemo: true } })) === childIds.length;

  return (
    <ParentIntlScope namespaces={["common", "parent.common", "parent.shell", "parent.view"]}>
      <div className="flex min-h-dvh flex-col bg-background">
        <a
          href="#main"
          className="sr-only z-50 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {t("skipLink")}
        </a>
        <ParentHeader
          homeHref="/parent"
          signedIn={!!ctx || !!session}
          staffLink={!!staff}
          childItems={ctx?.children.map((c) => ({ id: c.childId, name: c.displayName, coach: c.coach })) ?? []}
        />
        {/* Язык интерфейса — сразу под шапкой, чтобы его нашёл и тот, кто не читает по-русски; рядом пометка о черновом переводе. */}
        <div className="mx-auto flex w-full max-w-3xl items-start justify-end gap-3 px-4 pt-3 sm:px-6">
          <LocaleNote className="min-w-0 flex-1 pt-0.5" />
          <LocaleSwitcher compact />
        </div>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 pt-2 pb-12 outline-none sm:px-6 sm:pt-4">
          {children}
        </main>
        <ParentFooter demo={demo} />
      </div>
    </ParentIntlScope>
  );
}
