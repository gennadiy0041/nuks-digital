import type { Metadata } from "next";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AssessmentForm } from "@/components/cabinet/assessment-form";
import { Button } from "@/components/ui/button";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { getAssessmentPageData } from "@/lib/dal/assessments";
import { logChildView } from "@/lib/dal/lessons";
import { formatDate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cabinet");
  return { title: t("assessment.metaTitle") };
}

export default async function AssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireAuth();
  const data = await getAssessmentPageData(ctx, id);
  // Уровни ребёнка и прошлая оценка — доступ к данным ребёнка пишется в журнал.
  await logChildView(ctx, data.child.id, "assessment");
  const [t, locale] = await Promise.all([getTranslations("cabinet"), getAppLocale()]);
  const now = new Date();

  if (data.child.status !== "active") {
    const archived = data.child.status === "archived";
    return (
      <div role="status" className="flex flex-col items-start gap-4 rounded-2xl border border-destructive/20 bg-danger-soft p-6">
        <ShieldOff className="size-7 text-destructive" aria-hidden />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">{t("assessment.blockedTitle")}</h2>
          <p className="max-w-2xl text-foreground/80">
            {archived ? t("assessment.blockedArchived") : t("assessment.blockedStopped")}
          </p>
        </div>
        <Button asChild className="h-11 rounded-xl px-5">
          <Link href={`/app/children/${data.child.id}/edit#${archived ? "archive" : "consent"}`}>{t("assessment.blockedAction")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <AssessmentForm
      childId={data.child.id}
      kind={data.kind}
      theta={data.theta}
      currentLevels={data.currentLevels}
      lastAssessmentText={
        data.lastAssessment ? t("assessment.lastAssessment", { date: formatDate(data.lastAssessment.createdAt, { locale, now }) }) : null
      }
    />
  );
}
