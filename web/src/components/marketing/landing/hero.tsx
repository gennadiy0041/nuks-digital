import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, UserCheck } from "lucide-react";
import { CoachShelf } from "../coach-shelf";
import { ACCENT_TEXT, buttonPrimary, buttonSecondary, Container } from "../ui";

/** Первый экран: что это одним предложением, для кого, и полка с восемью войлочными тренерами. */
export async function Hero() {
  const t = await getTranslations("marketing.hero");
  return (
    <section
      aria-labelledby="hero-title"
      className="relative overflow-hidden bg-gradient-to-b from-peach-soft via-peach-soft/60 to-background"
    >
      <Container className="grid items-center gap-10 pt-9 pb-16 sm:pt-14 lg:grid-cols-[1.2fr_1fr] lg:gap-12 lg:pt-16 lg:pb-20">
        <div>
          <p
            className={`inline-flex items-center gap-2 rounded-full border border-[#e3ad84] bg-card/70 px-3.5 py-1.5 text-sm font-semibold ${ACCENT_TEXT}`}
          >
            <span aria-hidden className="size-2 rounded-full bg-[#6e7a33]" />
            {t("eyebrow")}
          </p>
          <h1
            id="hero-title"
            className="mt-5 font-display text-[1.8rem] leading-[1.16] font-bold tracking-tight text-balance sm:text-[2.45rem] lg:text-[2.4rem] xl:text-[2.6rem]"
          >
            {t("title")}
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-foreground/80 sm:text-[1.2rem]">{t("lead")}</p>
          <p className="mt-4 flex items-center gap-2 text-[17px] font-semibold">
            <UserCheck className="size-5 shrink-0 text-[#3f5875]" aria-hidden />
            {t("decides")}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link href="/demo" className={buttonPrimary}>
              {t("ctaDemo")}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
            <Link href="#pilot" className={buttonSecondary}>
              {t("ctaPilot")}
            </Link>
          </div>
          <p className="mt-4 max-w-md text-[15px] leading-snug text-muted-foreground">{t("note")}</p>
        </div>
        <CoachShelf caption={t("shelfCaption")} />
      </Container>
    </section>
  );
}
