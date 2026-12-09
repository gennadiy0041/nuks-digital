import { getTranslations } from "next-intl/server";
import { ACCENT_TEXT, Container, Section, SectionHeading } from "../ui";

/** Проблема — только факты из NUKS_SPEC.md §9: 237 217 детей с ООП 0–18 лет (ПМПК), ЗПР — одна из 8 категорий ПМПК, нужно ещё 3 408 специалистов. */
export async function Problem() {
  const t = await getTranslations("marketing.problem");
  const stats = [
    { value: t("childrenValue"), label: t("children"), source: t("childrenSource") },
    { value: t("zprValue"), label: t("zpr") },
    { value: t("teachersValue"), label: t("teachers"), source: t("teachersSource") },
  ];
  return (
    <Section id="problem" labelledBy="problem-title">
      <Container>
        <SectionHeading id="problem-title" eyebrow={t("eyebrow")} title={t("title")} />
        <ul className="mt-10 grid gap-4 sm:grid-cols-3">
          {stats.map((s) => (
            <li key={s.value} className="flex flex-col rounded-3xl border border-border bg-card p-6 sm:p-7">
              <span className={`font-display text-[2.4rem] leading-none font-bold whitespace-nowrap ${ACCENT_TEXT} lg:text-[2.8rem]`}>
                {s.value}
              </span>
              <span className="mt-4 text-[17px] leading-snug">{s.label}</span>
              {s.source && <span className="mt-auto pt-3 text-sm text-muted-foreground">{s.source}</span>}
            </li>
          ))}
        </ul>
        <p className="mt-10 max-w-3xl text-lg leading-relaxed text-foreground/85">{t("answer")}</p>
      </Container>
    </Section>
  );
}
