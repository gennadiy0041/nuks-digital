import { CircleCheck, CircleMinus, ShieldCheck, ShieldOff } from "lucide-react";
import { ConsentControls } from "@/components/parent/consent-controls";
import { getParentT } from "@/components/parent/intl";
import { ParentSection, type HeadingBase } from "@/components/parent/section";
import type { ParentConsentView } from "@/lib/dal/parents";
import { getAppLocale } from "@/i18n/locale";
import { DEMO_CONSENT_VERSION } from "@/lib/consent";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { relationKey } from "@/components/parent/relation";

/** «Согласие»: текущее согласие (редакция, дата, на что), отзыв и новое согласие от имени родителя. */
export async function ConsentCard({
  childId,
  childName,
  consent,
  signer,
  base,
  preview,
  now,
}: {
  childId: string;
  childName: string;
  consent: ParentConsentView | null;
  /** Вошедший законный представитель (в предпросмотре — null). */
  signer: { name: string; relation: string } | null;
  base: HeadingBase;
  preview: boolean;
  now: Date;
}) {
  const [t, tr, locale] = await Promise.all([getParentT("view.consent"), getParentT("common.relations"), getAppLocale()]);
  const active = !!consent && !consent.revokedAt;
  const signerLine = signer
    ? t("signer", { name: signer.name, relation: tr(relationKey(signer.relation)) })
    : t("signerPreview");

  const scopes = [
    { key: "processing", on: active, label: t("scopeProcessing") },
    { key: "research", on: active && !!consent?.research, label: t("scopeResearch") },
  ];

  return (
    <ParentSection id="consent" icon={ShieldCheck} title={t("title")} base={base}>
      <div className="space-y-4">
        <p
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold",
            active ? "bg-success-soft text-foreground" : "bg-danger-soft text-destructive",
          )}
        >
          {active ? <ShieldCheck className="size-4 text-success" aria-hidden /> : <ShieldOff className="size-4" aria-hidden />}
          {active ? t("activeBadge") : consent ? t("revokedBadge") : t("noneBadge")}
        </p>

        {consent && (
          <dl className="grid gap-x-6 gap-y-3 text-[15px] @lg:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">{active ? t("sinceLabel") : t("revokedLabel")}</dt>
              <dd className="font-medium">
                {formatDate(active ? consent.grantedAt : (consent.revokedAt ?? consent.grantedAt), { locale, now })}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t("byLabel")}</dt>
              <dd className="font-medium">
                {consent.guardianName}
                <span className="font-normal text-muted-foreground"> · {tr(relationKey(consent.relation))}</span>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t("versionLabel")}</dt>
              <dd className="font-medium">
                {consent.version === DEMO_CONSENT_VERSION ? t("versionDemo") : consent.version}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t("scopesLabel")}</dt>
              <dd>
                <ul className="space-y-1">
                  {scopes.map((s) => (
                    <li key={s.key} className="flex items-start gap-2">
                      {s.on ? (
                        <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                      ) : (
                        <CircleMinus className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                      <span>
                        {s.label}
                        <span className="sr-only">: {s.on ? t("scopeYes") : t("scopeNo")}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>
        )}

        <p className="max-w-2xl leading-relaxed text-muted-foreground">{active ? t("activeText") : t("revokedText")}</p>

        <ConsentControls
          childId={childId}
          childName={childName}
          active={active}
          research={!!consent?.research && active}
          signerLine={signerLine}
          preview={preview}
        />
      </div>
    </ParentSection>
  );
}
