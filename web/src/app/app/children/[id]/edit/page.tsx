import type { Metadata } from "next";
import { Info } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { CoachKey, ConstraintKey, GoalKey } from "@nuks/engine";
import { ArchivePanel } from "@/components/cabinet/archive-panel";
import { ChildEditForm } from "@/components/cabinet/child-edit-form";
import { CONSTRAINT_KEYS, GOAL_KEYS, kzYearMonth, orderedUnique } from "@/components/cabinet/child-rules";
import { ConsentPanel } from "@/components/cabinet/consent-panel";
import { DataRightsPanel } from "@/components/cabinet/data-rights-panel";
import { getRelationLabels, relationLabel } from "@/components/cabinet/relation-labels";
import { ChildTransferLink } from "@/components/team/child-transfer-link";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { isCoachKey } from "@/lib/coaches";
import { getChildForEdit } from "@/lib/dal/children";
import { logChildView } from "@/lib/dal/lessons";
import { formatDate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cabinet");
  return { title: t("edit.metaTitle") };
}

export default async function EditChildPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireAuth();
  const { child, activeConsent, consents } = await getChildForEdit(ctx, id);
  // Профиль, законный представитель и история согласий — доступ к данным ребёнка пишется в журнал.
  await logChildView(ctx, child.id, "edit");
  const [t, locale, relationLabels] = await Promise.all([getTranslations("cabinet"), getAppLocale(), getRelationLabels()]);
  const now = new Date();
  const writable = child.status === "active";

  return (
    <div className="max-w-4xl space-y-6">
      <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">{t("edit.title")}</h2>

      {!writable && (
        <p role="status" className="flex items-start gap-2.5 rounded-xl border bg-secondary/60 px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-denim" aria-hidden />
          {t("edit.readOnly", { reason: child.status === "archived" ? t("edit.readOnlyArchived") : t("edit.readOnlyStopped") })}
        </p>
      )}

      <ChildEditForm
        childId={child.id}
        initial={{
          displayName: child.displayName,
          birthYear: child.birthYear,
          birthMonth: child.birthMonth,
          goals: orderedUnique(child.goals, GOAL_KEYS) as GoalKey[],
          constraints: orderedUnique(child.constraints, CONSTRAINT_KEYS) as ConstraintKey[],
          note: child.note ?? "",
          coach: (isCoachKey(child.coach) ? child.coach : "bear") as CoachKey,
        }}
        initialBlocked={child.blocked}
        today={kzYearMonth(now)}
        disabled={!writable}
      />

      <ConsentPanel
        childId={child.id}
        status={child.status}
        active={
          activeConsent
            ? {
                guardianName: activeConsent.guardianName,
                relation: relationLabel(relationLabels, activeConsent.relation),
                version: activeConsent.version,
                grantedText: formatDate(activeConsent.grantedAt, { locale, now }),
                research: activeConsent.research,
              }
            : null
        }
        history={consents
          .filter((c) => c.revokedAt)
          .map((c) => ({
            id: c.id,
            text: t("consent.historyItem", { date: formatDate(c.grantedAt, { locale, now }), version: c.version, guardian: c.guardianName }),
            closedText: c.revokedAt ? t("consent.revokedAt", { date: formatDate(c.revokedAt, { locale, now }) }) : null,
          }))}
        relationLabels={relationLabels}
      />

      {/* Руководителю и старшему специалисту: кто ведёт ребёнка и «Передать другому специалисту». */}
      <ChildTransferLink ctx={ctx} childId={child.id} />

      <ArchivePanel childId={child.id} childName={child.displayName} status={child.status} />

      <DataRightsPanel childId={child.id} childName={child.displayName} canDelete={ctx.isHead} />
    </div>
  );
}
