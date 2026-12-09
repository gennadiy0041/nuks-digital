import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Gamepad2, Heart } from "lucide-react";
import { KidPreview, type KidPreviewLabels } from "../kid-preview";
import { buttonSecondary, Container, Section, SectionHeading } from "../ui";

/** Что видит ребёнок: превью детского экрана из настоящих данных + принципы детского режима (PROMPT §8). */
export async function KidSection() {
  const t = await getTranslations("marketing.kid");
  const labels: KidPreviewLabels = {
    label: t("previewLabel"),
    childName: t("previewChild"),
    station: t("previewStation", { current: 2, total: 5 }),
    listen: t("previewListen"),
    done: t("previewDone"),
    mirror: t("previewMirror"),
  };
  return (
    <Section id="kid" labelledBy="kid-title" className="bg-peach-soft/70">
      <Container className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:gap-16">
        <div className="lg:order-2">
          <SectionHeading id="kid-title" eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
          <ul className="mt-8 space-y-3">
            {(t.raw("points") as string[]).map((p) => (
              <li key={p} className="flex gap-3 text-[17px] leading-snug">
                <Heart className="mt-1 size-4 shrink-0 fill-[#a8533a]/15 text-[#8f4430]" aria-hidden />
                <span>{p}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 flex items-start gap-3 rounded-2xl bg-card/80 p-4 text-[15px] leading-snug">
            <Gamepad2 className="mt-0.5 size-5 shrink-0 text-[#3f5875]" aria-hidden />
            {t("games")}
          </p>
          <Link href="/kid/play" data-testid="landing-kid-play" className={`${buttonSecondary} mt-5`}>
            {t("playCta")}
            <ArrowRight className="size-5" aria-hidden />
          </Link>
        </div>
        <figure className="lg:order-1">
          {/* Портрет на телефоне и ноутбуке, альбом на планшете: детский режим работает в обеих ориентациях. */}
          <KidPreview labels={labels} layout="portrait" className="mx-auto max-w-[24rem] sm:hidden lg:block lg:max-w-[27rem]" />
          <KidPreview labels={labels} layout="landscape" className="mx-auto hidden max-w-[40rem] sm:block lg:hidden" />
          <figcaption className="mt-4 text-center text-sm text-muted-foreground">{t("previewNote")}</figcaption>
        </figure>
      </Container>
    </Section>
  );
}
