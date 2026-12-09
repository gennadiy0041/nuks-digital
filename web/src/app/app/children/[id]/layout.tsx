import Link from "next/link";
import { ChevronRight, Pencil } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ChildAvatar } from "@/components/cabinet/child-avatar";
import { ChildTabs } from "@/components/cabinet/child-tabs";
import { ChildStatusBadge } from "@/components/cabinet/ui";
import { Button } from "@/components/ui/button";
import { requireAuth } from "@/lib/auth/context";
import { getChildHeader } from "@/lib/dal/children";
import { getAppLocale } from "@/i18n/locale";
import { formatAgeText, formatDate } from "@/lib/format";

/**
 * Шапка всех страниц ребёнка: аватар (любимый тренер), имя, возраст, статус согласия и вкладки.
 * Доступ проверяется здесь до начала потоковой отдачи: чужой ребёнок → 404 (getAccessibleChild).
 * ВАЖНО: не добавлять loading.tsx выше этого сегмента — иначе 404 уйдёт со статусом 200.
 */
export default async function ChildLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireAuth();
  const { child, consent } = await getChildHeader(ctx, id);
  const [t, locale] = await Promise.all([getTranslations("cabinet"), getAppLocale()]);
  const now = new Date();

  const consentNote =
    child.status === "stopped" && consent?.revokedAt
      ? t("childHeader.consentRevoked", { date: formatDate(consent.revokedAt, { locale, now }) })
      : consent && !consent.revokedAt
        ? t("childHeader.consentSince", { date: formatDate(consent.grantedAt, { locale, now }) })
        : null;

  return (
    <div className="mx-auto max-w-6xl">
      <nav aria-label={t("childHeader.breadcrumb")} className="mb-4">
        <ol className="flex items-center gap-1 text-sm text-muted-foreground">
          <li>
            <Link href="/app/children" className="inline-flex min-h-8 items-center rounded-md hover:text-foreground hover:underline">
              {t("children.title")}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-4" />
          </li>
          <li aria-current="page" className="truncate font-medium text-foreground">
            {child.displayName}
          </li>
        </ol>
      </nav>

      <header className="flex items-start gap-4">
        <ChildAvatar coach={child.coach} size={72} className="hidden sm:inline-flex" />
        <ChildAvatar coach={child.coach} size={56} className="sm:hidden" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl leading-tight font-bold tracking-tight break-words sm:text-3xl">{child.displayName}</h1>
          <p className="mt-1 text-muted-foreground">
            {formatAgeText(child.birthYear, child.birthMonth, now, locale)}
            {child.isDemo && <span> · {t("childHeader.demoProfile")}</span>}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <ChildStatusBadge status={child.status} />
            {consentNote && <span className="text-xs text-muted-foreground">{consentNote}</span>}
          </div>
        </div>
        <Button asChild variant="outline" className="h-11 shrink-0 rounded-xl px-3 sm:px-4">
          <Link href={`/app/children/${child.id}/edit`} aria-label={t("childHeader.editAria")}>
            <Pencil className="size-4" aria-hidden />
            <span className="hidden sm:inline">{t("childHeader.edit")}</span>
          </Link>
        </Button>
      </header>

      <div className="mt-6">
        <ChildTabs childId={child.id} />
      </div>
      <div className="pt-6">{children}</div>
    </div>
  );
}
