import { getTranslations } from "next-intl/server";
import { ClipboardList, FileText, Gauge, MonitorSmartphone, Radar, Repeat, Sparkles } from "lucide-react";
import { AiBadge } from "@/components/ai-badge";
import { Container, IconBadge, Section, SectionHeading } from "../ui";

const STEPS = [
  { key: "assessment", icon: ClipboardList },
  { key: "profile", icon: Radar },
  { key: "plan", icon: Sparkles },
  { key: "lesson", icon: MonitorSmartphone },
  { key: "measure", icon: Gauge },
  { key: "report", icon: FileText },
] as const;

/** Цикл: оценка → цифровой профиль → AI-план с объяснением → занятие на двух экранах → замер → отчёт родителю. */
export async function HowItWorks() {
  const t = await getTranslations("marketing.how");
  const tc = await getTranslations("common");
  return (
    <Section id="how" labelledBy="how-title" className="bg-secondary/45">
      <Container>
        <SectionHeading id="how-title" eyebrow={t("eyebrow")} title={t("title")} />
        <ol className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {STEPS.map(({ key, icon: Icon }, i) => (
            <li key={key} className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-6">
              <div className="flex items-center justify-between gap-3">
                <span
                  aria-hidden
                  className="flex size-10 items-center justify-center rounded-full bg-primary font-display text-base font-bold text-primary-foreground"
                >
                  {i + 1}
                </span>
                <IconBadge>
                  <Icon />
                </IconBadge>
              </div>
              <h3 className="mt-1 font-display text-lg leading-snug font-bold">
                <span className="sr-only">{i + 1}. </span>
                {t(`steps.${key}.title`)}
              </h3>
              <p className="leading-relaxed text-muted-foreground">{t(`steps.${key}.text`)}</p>
              {key === "plan" && <AiBadge className="mt-auto self-start rounded-2xl text-[13px] leading-snug" label={tc("aiBadge")} />}
            </li>
          ))}
        </ol>
        <p className="mt-6 flex items-start gap-3 rounded-2xl border border-dashed border-[#d9b99c] bg-card/70 p-4 text-[17px] leading-snug sm:items-center">
          <Repeat className="mt-0.5 size-5 shrink-0 text-[#3f5875] sm:mt-0" aria-hidden />
          {t("loop")}
        </p>
      </Container>
    </Section>
  );
}
