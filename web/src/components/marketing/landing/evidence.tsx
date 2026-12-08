import { getTranslations } from "next-intl/server";
import { Award, FileCheck2, Info, ScrollText, Signature } from "lucide-react";
import { ACCENT_TEXT, Container, IconBadge, Section, SectionHeading } from "../ui";

const DOCS = [
  { key: "directors", icon: FileCheck2 },
  { key: "reviews", icon: ScrollText },
  { key: "copyright", icon: Award },
  { key: "consent", icon: Signature },
] as const;

/**
 * Апробация и документы — формулировки дословно из NUKS_SPEC.md §9, без преувеличений,
 * с обязательной оговоркой: это апробация бумажной методики, а не доказательство эффекта платформы.
 */
export async function Evidence() {
  const t = await getTranslations("marketing.evidence");
  return (
    <Section id="evidence" labelledBy="evidence-title">
      <Container>
        <SectionHeading id="evidence-title" eyebrow={t("eyebrow")} title={t("title")} />
        <div className="mt-10 grid gap-4 lg:grid-cols-[1.45fr_1fr]">
          <article className="rounded-3xl border border-border bg-card p-6 sm:p-8" aria-labelledby="approbation-title">
            <h3 id="approbation-title" className="font-display text-xl font-bold">
              {t("approbation")}
            </h3>
            <p className="mt-1 text-[17px] text-muted-foreground">{t("school")}</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                { value: t("maturityValue"), text: t("maturity") },
                { value: t("selfEsteemValue"), text: t("selfEsteem") },
              ].map((s) => (
                <div key={s.value} className="rounded-2xl bg-peach-soft/80 p-5">
                  <p aria-hidden className={`font-display text-[2.2rem] leading-none font-bold whitespace-nowrap ${ACCENT_TEXT}`}>
                    {s.value}
                  </p>
                  <p className="mt-3 text-[17px] leading-snug">{s.text}</p>
                </div>
              ))}
            </div>
            <p className="mt-5 text-[17px]">{t("rodina")}</p>
            <p className="mt-6 flex gap-3 rounded-2xl border border-[#e6cf9f] bg-warning-soft p-4 leading-snug">
              <Info className="mt-0.5 size-5 shrink-0 text-[#7a5514]" aria-hidden />
              <span className="font-medium">{t("caveat")}</span>
            </p>
          </article>

          <article className="rounded-3xl border border-border bg-card p-6 sm:p-8" aria-labelledby="docs-title">
            <h3 id="docs-title" className="font-display text-xl font-bold">
              {t("docsTitle")}
            </h3>
            <ul className="mt-5 space-y-4">
              {DOCS.map(({ key, icon: Icon }) => (
                <li key={key} className="flex items-center gap-4">
                  <IconBadge className="size-11 rounded-xl [&_svg]:size-5">
                    <Icon />
                  </IconBadge>
                  <span className="text-[17px] leading-snug font-medium">{t(`docs.${key}`)}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </Container>
    </Section>
  );
}
