import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import { Container, Section, SectionHeading } from "../ui";

const MEMBERS = [
  { key: "gennadiy", tint: "bg-[#3f5875] text-[#fff8f0]" },
  { key: "ulan", tint: "bg-[#a8533a] text-[#fff8f0]" },
  { key: "aida", tint: "bg-[#8a6a2f] text-[#fff8f0]" },
  { key: "zakhlebaeva", tint: "bg-[#5f6b2b] text-[#fff8f0]" },
  { key: "panchuk", tint: "bg-[#7e5a8c] text-[#fff8f0]" },
] as const;

/** Команда (состав и роли — от владельца проекта, декабрь 2026). Без фотографий: монограммы-«пуговицы». */
export async function Team() {
  const t = await getTranslations("marketing.team");
  return (
    <Section id="team" labelledBy="team-title">
      <Container>
        <SectionHeading id="team-title" eyebrow={t("eyebrow")} title={t("title")} />
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {MEMBERS.map(({ key, tint }) => (
            <li key={key} className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5 xl:flex-col xl:items-start">
              <span
                aria-hidden
                className={cn(
                  "flex size-14 shrink-0 items-center justify-center rounded-full font-display text-base font-bold shadow-[inset_0_-3px_0_rgba(0,0,0,0.15)] outline-2 outline-offset-[-6px] outline-white/40 outline-dashed",
                  tint,
                )}
              >
                {t(`members.${key}.initials`)}
              </span>
              <div>
                <h3 className="font-display text-[17px] leading-snug font-bold">{t(`members.${key}.name`)}</h3>
                <p className="mt-1 text-[15px] leading-snug text-muted-foreground">{t(`members.${key}.role`)}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">{t("note")}</p>
      </Container>
    </Section>
  );
}
