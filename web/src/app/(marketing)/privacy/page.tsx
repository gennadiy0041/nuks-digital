import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronDown, ShieldCheck } from "lucide-react";
import { Container, Eyebrow, textLink } from "@/components/marketing/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.meta");
  return { title: t("privacyTitle"), description: t("privacyDescription"), alternates: { canonical: "/privacy" } };
}

const SECTIONS = [
  "data",
  "notCollected",
  "purpose",
  "storage",
  "access",
  "retention",
  "rights",
  "cookies",
  "security",
  "contact",
] as const;

const anchor = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex gap-3 leading-relaxed">
          <span aria-hidden className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-[#a8533a]" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Уведомление о конфиденциальности простым языком (на основе docs/PRIVACY.md). */
export default async function PrivacyPage() {
  const t = await getTranslations("marketing.privacy");
  const s = (key: string) => `sections.${key}`;

  const toc = (
    <ol className="space-y-1">
      {SECTIONS.map((key) => (
        <li key={key}>
          <a
            href={`#${anchor(key)}`}
            className="flex min-h-11 items-center rounded-lg px-2 text-[15px] text-foreground/80 hover:bg-secondary hover:text-foreground"
          >
            {t(`${s(key)}.title`)}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div>
      <div className="felt bg-peach-soft">
        <Container className="py-12 sm:py-16">
          <div className="max-w-3xl">
            <Eyebrow>{t("eyebrow")}</Eyebrow>
            <h1 className="mt-3 font-display text-[1.9rem] leading-[1.15] font-bold tracking-tight sm:text-[2.6rem]">
              {t("title")}
            </h1>
            <p className="mt-3 text-[15px] text-muted-foreground">{t("updated")}</p>
            <p className="mt-5 text-lg leading-relaxed text-foreground/85">{t("intro")}</p>
          </div>
        </Container>
      </div>

      <Container className="grid gap-10 py-10 sm:py-14 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <details className="rounded-2xl border border-border bg-card p-3 lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-2 font-semibold [&::-webkit-details-marker]:hidden">
              {t("tocTitle")}
              <ChevronDown className="size-5 text-muted-foreground" aria-hidden />
            </summary>
            <div className="mt-2">{toc}</div>
          </details>
          <nav aria-label={t("tocTitle")} className="hidden lg:block">
            <p className="mb-2 px-2 text-[13px] font-semibold tracking-[0.14em] text-[#8f4430] uppercase">{t("tocTitle")}</p>
            {toc}
          </nav>
        </aside>

        <div className="max-w-3xl space-y-12 text-[17px]">
          <section aria-labelledby="summary" className="rounded-3xl border border-[#d5dfea] bg-ai-soft p-6 sm:p-8">
            <h2 id="summary" className="flex items-center gap-2.5 font-display text-xl font-bold">
              <ShieldCheck className="size-6 text-[#3f5875]" aria-hidden />
              {t("summaryTitle")}
            </h2>
            <div className="mt-4">
              <Bullets items={t.raw("summary") as string[]} />
            </div>
          </section>

          {SECTIONS.map((key) => (
            <section key={key} id={anchor(key)} aria-labelledby={`${anchor(key)}-title`} className="scroll-mt-24">
              <h2 id={`${anchor(key)}-title`} className="font-display text-[1.35rem] leading-snug font-bold sm:text-2xl">
                {t(`${s(key)}.title`)}
              </h2>
              <div className="mt-4 space-y-4 leading-relaxed">
                {key === "data" && (
                  <>
                    <h3 className="font-semibold">{t(`${s(key)}.childTitle`)}</h3>
                    <Bullets items={t.raw(`${s(key)}.child`) as string[]} />
                    {(["consent", "staff", "parents", "journal", "requests"] as const).map((sub) => (
                      <div key={sub}>
                        <h3 className="font-semibold">{t(`${s(key)}.${sub}Title`)}</h3>
                        <p className="mt-1 text-foreground/85">{t(`${s(key)}.${sub}`)}</p>
                      </div>
                    ))}
                  </>
                )}
                {key === "notCollected" && <p>{t(`${s(key)}.text`)}</p>}
                {(key === "purpose" ||
                  key === "storage" ||
                  key === "access" ||
                  key === "retention" ||
                  key === "cookies" ||
                  key === "security") && <Bullets items={t.raw(`${s(key)}.text`) as string[]} />}
                {key === "rights" && (
                  <>
                    <Bullets items={t.raw(`${s(key)}.text`) as string[]} />
                    <p className="rounded-2xl bg-secondary/70 p-4">{t(`${s(key)}.how`)}</p>
                  </>
                )}
                {key === "contact" && (
                  <p>
                    {t.rich(`${s(key)}.text`, {
                      link: (chunks) => (
                        <Link href="/#pilot" className={textLink}>
                          {chunks}
                        </Link>
                      ),
                    })}
                  </p>
                )}
              </div>
            </section>
          ))}
        </div>
      </Container>
    </div>
  );
}
