import { Fragment } from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Building2, CalendarRange, UserRound } from "lucide-react";
import { ACCENT_TEXT, buttonPrimary, Container, IconBadge, Section, SectionHeading } from "../ui";

/**
 * Цена шрифтом Unbounded, но знак «₸» — шрифтом Golos: у Unbounded он лежит в наборе latin-ext (~115 КБ),
 * и браузер качал бы его ради трёх символов. У Golos этот набор ~19 КБ, а знак выглядит почти так же.
 */
function Price({ value }: { value: string }) {
  const parts = value.split("₸");
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {part}
          {i < parts.length - 1 && <span className="font-sans">₸</span>}
        </Fragment>
      ))}
    </>
  );
}

/** Предварительные тарифы (гипотеза из NUKS_SPEC.md §9) и бесплатный пилот февраль–май 2027. Онлайн-оплаты нет. */
export async function Pricing() {
  const t = await getTranslations("marketing.pricing");
  const plans = [
    { key: "center", icon: Building2 },
    { key: "private", icon: UserRound },
  ] as const;
  return (
    <Section id="pricing" labelledBy="pricing-title" className="bg-secondary/45">
      <Container>
        <SectionHeading id="pricing-title" eyebrow={t("eyebrow")} title={t("title")} />
        <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map(({ key, icon: Icon }) => (
            <li key={key} className="flex flex-col rounded-3xl border border-border bg-card p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <IconBadge>
                  <Icon />
                </IconBadge>
                <span className="rounded-full border border-[#e3ad84] px-3 py-1 text-[13px] font-semibold text-[#8f4430]">
                  {t("badge")}
                </span>
              </div>
              <h3 className="mt-5 font-display text-xl font-bold">{t(`${key}.name`)}</h3>
              <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
                <span className={`font-display text-[2rem] leading-none font-bold whitespace-nowrap ${ACCENT_TEXT}`}>
                  <Price value={t(`${key}.price`)} />
                </span>
                <span className="text-muted-foreground">{t("perMonth")}</span>
              </p>
              <p className="mt-4 leading-relaxed text-muted-foreground">{t(`${key}.text`)}</p>
            </li>
          ))}
          <li className="felt flex flex-col rounded-3xl bg-peach p-6 shadow-[0_24px_40px_-28px_rgba(91,52,28,0.6)] sm:p-7 md:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between gap-3">
              <IconBadge className="bg-card/80">
                <CalendarRange />
              </IconBadge>
              <span className="rounded-full bg-card/80 px-3 py-1 text-[13px] font-semibold text-[#8f4430]">
                {t("pilot.period")}
              </span>
            </div>
            <h3 className="mt-5 font-display text-xl font-bold">{t("pilot.name")}</h3>
            <p className="mt-3 font-display text-[2rem] leading-none font-bold whitespace-nowrap text-[#8f4430]">
              <Price value={t("pilot.price")} />
            </p>
            <p className="mt-4 leading-relaxed">{t("pilot.text")}</p>
            <Link href="#pilot" className={`${buttonPrimary} mt-6 self-start`}>
              {t("pilot.cta")}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          </li>
        </ul>
        <p className="mt-6 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">{t("note")}</p>
      </Container>
    </Section>
  );
}
