import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DEFAULT_SETTINGS } from "@nuks/engine";
import { SettingsForm } from "@/components/cabinet/settings-form";
import { PageHeader } from "@/components/cabinet/ui";
import { requireAuth } from "@/lib/auth/context";
import { getSettings } from "@/lib/dal/settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cabinet");
  return { title: t("settings.metaTitle") };
}

export default async function SettingsPage() {
  const ctx = await requireAuth();
  const t = await getTranslations("cabinet");
  const settings = await getSettings(ctx);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("settings.title")} description={t("settings.subtitle")} />
      <SettingsForm
        initial={{
          weights: { ...settings.weights },
          target: settings.target,
          sessionMin: settings.sessionMin,
          gamification: settings.gamification,
          showScores: settings.showScores,
          kidExitPin: settings.kidExitPin,
        }}
        defaults={{
          weights: { ...DEFAULT_SETTINGS.weights },
          target: DEFAULT_SETTINGS.target,
          sessionMin: DEFAULT_SETTINGS.sessionMin,
          gamification: DEFAULT_SETTINGS.gamification,
          showScores: DEFAULT_SETTINGS.showScores,
        }}
      />
    </div>
  );
}
