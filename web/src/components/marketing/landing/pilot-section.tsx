import { getTranslations } from "next-intl/server";
import { CalendarRange, MessageCircle } from "lucide-react";
import { CoachImage } from "@/components/coach-image";
import { PilotForm } from "../pilot-form";
import { Container, Section, SectionHeading } from "../ui";

/** Заявка на бесплатный пилот: единственный публичный способ связаться с командой (публичной почты нет). */
export async function PilotSection() {
  const t = await getTranslations("marketing.pilot");
  const tp = await getTranslations("marketing.pricing.pilot");
  return (
    <Section id="pilot" labelledBy="pilot-title" className="felt bg-peach-soft">
      <Container className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
        <div className="flex flex-col">
          <SectionHeading id="pilot-title" eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
          <ul className="mt-6 space-y-3 text-[17px]">
            <li className="flex items-center gap-3">
              <CalendarRange className="size-5 shrink-0 text-[#8f4430]" aria-hidden />
              {tp("period")}
            </li>
            <li className="flex items-center gap-3">
              <MessageCircle className="size-5 shrink-0 text-[#8f4430]" aria-hidden />
              {t("contactNote")}
            </li>
          </ul>
          <div className="mt-10 hidden w-44 self-center lg:mt-auto lg:block lg:self-start">
            <CoachImage coach="fox" alt="" sizes="176px" className="drop-shadow-[0_10px_12px_rgba(91,52,28,0.25)]" />
          </div>
        </div>
        <div className="rounded-[1.75rem] border border-[#ead3bd] bg-card p-5 shadow-[0_30px_60px_-36px_rgba(91,52,28,0.55)] sm:p-8 lg:self-start">
          <PilotForm />
        </div>
      </Container>
    </Section>
  );
}
