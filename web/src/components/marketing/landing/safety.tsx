import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Ban, FlaskConical, Lightbulb, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Container, IconBadge, Section, SectionHeading } from "../ui";

const ITEMS = [
  { key: "diagnosis", icon: ShieldCheck },
  { key: "specialist", icon: UserCheck },
  { key: "manual", icon: Ban },
  { key: "explained", icon: Lightbulb },
  { key: "tested", icon: FlaskConical, highlight: true },
  { key: "data", icon: Lock },
] as const;

/** Безопасность и этика: без диагнозов, решение за специалистом, КС не цифруется, объяснения, 1 000 профилей в CI, минимум данных. */
export async function Safety() {
  const t = await getTranslations("marketing.safety");
  return (
    <Section id="safety" labelledBy="safety-title" className="bg-ai-soft">
      <Container>
        <SectionHeading id="safety-title" eyebrow={t("eyebrow")} title={t("title")} />
        <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {ITEMS.map(({ key, icon: Icon, ...rest }) => {
            const highlight = "highlight" in rest && rest.highlight;
            return (
              <li
                key={key}
                className={cn(
                  "flex flex-col gap-3 rounded-3xl border bg-card p-6",
                  highlight ? "border-[#3f5875]/40 ring-2 ring-[#3f5875]/15" : "border-[#d5dfea]",
                )}
              >
                <IconBadge className="bg-[#e6edf4] text-[#3f5875]">
                  <Icon />
                </IconBadge>
                <h3 className="font-display text-lg leading-snug font-bold">{t(`items.${key}.title`)}</h3>
                <p className="leading-relaxed text-muted-foreground">{t(`items.${key}.text`)}</p>
              </li>
            );
          })}
        </ul>
        <Link
          href="/privacy"
          className="mt-8 inline-flex min-h-11 items-center gap-2 rounded-xl font-semibold text-[#3f5875] underline decoration-[#3f5875]/40 underline-offset-4 hover:decoration-[#3f5875]"
        >
          {t("privacyLink")}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </Container>
    </Section>
  );
}
