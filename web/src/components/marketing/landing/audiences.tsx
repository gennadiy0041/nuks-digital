import { getTranslations } from "next-intl/server";
import { Building2, Check, HeartHandshake, Smile, UserRoundCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Container, IconBadge, Section, SectionHeading } from "../ui";

const AUDIENCES = [
  { key: "specialists", icon: UserRoundCheck, tint: "bg-[#e6edf4] text-[#3f5875]" },
  { key: "centers", icon: Building2, tint: "bg-peach-soft text-[#8f4430]" },
  { key: "parents", icon: HeartHandshake, tint: "bg-[#eef0dd] text-[#4f5a22]" },
  { key: "children", icon: Smile, tint: "bg-[#fbf0d9] text-[#7a5514]" },
] as const;

/** Для кого: специалисты, центры, родители, дети. */
export async function Audiences() {
  const t = await getTranslations("marketing.audiences");
  return (
    <Section id="for-whom" labelledBy="for-whom-title">
      <Container>
        <SectionHeading id="for-whom-title" eyebrow={t("eyebrow")} title={t("title")} />
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map(({ key, icon: Icon, tint }) => (
            <li key={key} className="flex flex-col rounded-3xl border border-border bg-card p-6">
              <IconBadge className={cn(tint)}>
                <Icon />
              </IconBadge>
              <h3 className="mt-4 font-display text-lg font-bold">{t(`${key}.title`)}</h3>
              <p className="text-[15px] text-muted-foreground">{t(`${key}.subtitle`)}</p>
              <ul className="mt-4 space-y-2.5">
                {(t.raw(`${key}.points`) as string[]).map((p) => (
                  <li key={p} className="flex gap-2.5 text-[15px] leading-snug">
                    <Check className="mt-0.5 size-4 shrink-0 text-[#5f6b2b]" strokeWidth={3} aria-hidden />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}
