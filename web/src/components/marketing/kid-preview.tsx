import { Check, FlipHorizontal2, Volume2 } from "lucide-react";
import { useLocale } from "next-intl";
import { exerciseText, getExercise } from "@nuks/engine";
import { CoachImage } from "@/components/coach-image";
import { DemoContentBadge } from "@/components/ai-badge";
import { toLang } from "@/components/lesson/format";
import { COACHES } from "@/lib/coaches";
import { cn } from "@/lib/utils";

/** Упражнение для превью: «Цапля» из демо-каталога движка (тренер — медвежонок). */
const PREVIEW_EXERCISE = "NX-MOT-01";
const STATIONS = 5;
const CURRENT = 2;

/**
 * Размеры — в единицах контейнера (cqw): превью одинаково читается при любой ширине.
 * Портрет — телефон и ноутбук (колонка рядом с текстом), альбом — планшет (одна широкая колонка).
 */
const LAYOUTS = {
  portrait: {
    screen: "aspect-[3/4]",
    top: "gap-[2cqw] px-[4.5cqw] pt-[4.5cqw]",
    name: "px-[3.6cqw] py-[1.3cqw] text-[4.8cqw]",
    line: "h-[0.9cqw] w-[3.2cqw]",
    dotDone: "size-[5.2cqw]",
    dotCurrent: "size-[6.6cqw] ring-[1cqw]",
    dotNext: "size-[5.2cqw]",
    check: "size-[3.2cqw]",
    station: "text-[3.6cqw]",
    middle: "flex-col items-center gap-[2.5cqw] px-[4.5cqw] pt-[2cqw]",
    coach: "h-[50%] w-full",
    card: "w-full rounded-[4cqw] p-[4cqw]",
    exName: "text-[6.6cqw]",
    instr: "mt-[1.8cqw] text-[4.4cqw]",
    chip: "mt-[2.4cqw] gap-[1.2cqw] px-[2.6cqw] py-[1cqw] text-[3.6cqw]",
    chipIcon: "size-[3.8cqw]",
    buttons: "gap-[3cqw] p-[4.5cqw]",
    button: "h-[14.5cqw] gap-[1.4cqw] rounded-[4cqw] px-[2cqw] text-[3.9cqw] leading-tight",
    buttonIcon: "size-[5.2cqw]",
  },
  landscape: {
    screen: "aspect-[4/3]",
    top: "gap-[2cqw] px-[3cqw] pt-[3cqw]",
    name: "px-[2.4cqw] py-[0.9cqw] text-[3cqw]",
    line: "h-[0.6cqw] w-[2.2cqw]",
    dotDone: "size-[3.4cqw]",
    dotCurrent: "size-[4.4cqw] ring-[0.7cqw]",
    dotNext: "size-[3.4cqw]",
    check: "size-[2.1cqw]",
    station: "text-[2.4cqw]",
    middle: "flex-row items-end gap-[3cqw] px-[3cqw]",
    coach: "h-[94%] w-[46%]",
    card: "mb-[5cqw] w-[54%] rounded-[2.6cqw] p-[2.8cqw]",
    exName: "text-[4.2cqw]",
    instr: "mt-[1.2cqw] text-[2.8cqw]",
    chip: "mt-[1.6cqw] gap-[0.8cqw] px-[1.8cqw] py-[0.6cqw] text-[2.3cqw]",
    chipIcon: "size-[2.5cqw]",
    buttons: "gap-[2cqw] p-[3cqw]",
    button: "h-[9.5cqw] gap-[1cqw] rounded-[2.6cqw] px-[1.4cqw] text-[2.9cqw] leading-tight",
    buttonIcon: "size-[3.4cqw]",
  },
} as const;

export interface KidPreviewLabels {
  label: string;
  childName: string;
  station: string;
  listen: string;
  done: string;
  mirror: string;
}

/**
 * Превью детского экрана на лендинге — из настоящих данных движка и изображений тренеров, а не скриншот.
 * Это картинка (role="img" с подробной подписью): кнопки в превью не нажимаются.
 */
export function KidPreview({
  labels,
  layout = "portrait",
  className,
}: {
  labels: KidPreviewLabels;
  layout?: keyof typeof LAYOUTS;
  className?: string;
}) {
  const L = LAYOUTS[layout];
  const lang = toLang(useLocale());
  const ex = getExercise(PREVIEW_EXERCISE);
  const text = ex ? exerciseText(ex, lang) : null;
  const coach = COACHES[ex?.coach ?? "bear"];
  const description = [
    labels.label,
    labels.childName,
    labels.station,
    text ? `«${text.name}»: ${text.instructions[0] ?? ""}` : "",
    `${labels.listen}, ${labels.done}`,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <div className={cn("rounded-[2.2rem] bg-[#3b2a20] p-2.5 shadow-[0_30px_60px_-30px_rgba(43,27,18,0.7)] sm:p-3.5", className)}>
      <div
        role="img"
        aria-label={description}
        className={cn("felt @container relative flex flex-col overflow-hidden rounded-[1.6rem] bg-kid-bg text-kid-ink", L.screen)}
      >
        {/* Верх: имя ребёнка и карта маршрута «станция N из M» */}
        <div className={cn("flex items-center justify-between", L.top)}>
          <span className={cn("rounded-full bg-kid-card font-display font-bold shadow-[0_2px_0_rgba(91,52,28,0.12)]", L.name)}>
            {labels.childName}
          </span>
          <div className="flex flex-col items-end gap-[1cqw]">
            <div className="flex items-center">
              {Array.from({ length: STATIONS }, (_, i) => {
                const n = i + 1;
                return (
                  <div key={n} className="flex items-center">
                    {i > 0 && <span className={cn(L.line, n <= CURRENT ? "bg-[#a8533a]/70" : "bg-[#efc9a6]")} />}
                    <span
                      className={cn(
                        "flex items-center justify-center rounded-full",
                        n < CURRENT && cn(L.dotDone, "bg-[#6e7a33] text-[#fff8f0]"),
                        n === CURRENT && cn(L.dotCurrent, "bg-[#a8533a] ring-[#fff6ea]"),
                        n > CURRENT && cn(L.dotNext, "bg-kid-card"),
                      )}
                    >
                      {n < CURRENT && <Check className={L.check} strokeWidth={3} />}
                    </span>
                  </div>
                );
              })}
            </div>
            <span className={cn("font-semibold text-kid-ink/80", L.station)}>{labels.station}</span>
          </div>
        </div>

        {/* Середина: тренер и карточка упражнения */}
        <div className={cn("flex min-h-0 flex-1", L.middle)}>
          <div className={cn("relative flex items-end justify-center", L.coach)}>
            <span className="absolute bottom-[1%] h-[14%] w-[72%] rounded-[50%] bg-[#efc9a6]" />
            <CoachImage
              coach={coach.key}
              alt=""
              breathe
              sizes="(min-width: 1024px) 280px, (min-width: 640px) 36vw, 48vw"
              className="relative h-full w-auto max-w-full"
            />
          </div>
          {text && (
            <div className={cn("relative bg-kid-card shadow-[0_3px_0_rgba(91,52,28,0.12)]", L.card)}>
              <div className="flex flex-wrap items-center gap-[1.4cqw]">
                <span className={cn("font-display leading-none font-bold", L.exName)}>{text.name}</span>
                <DemoContentBadge className="border-[#7a5514]/30 text-[#7a5514]" />
              </div>
              <p className={cn("leading-snug", L.instr)}>{text.instructions[0]}</p>
              <span className={cn("inline-flex items-center rounded-full bg-[#e6edf4] font-semibold text-[#3f5875]", L.chip)}>
                <FlipHorizontal2 className={L.chipIcon} />
                {labels.mirror}
              </span>
            </div>
          )}
        </div>

        {/* Низ: крупные кнопки (на настоящем экране — не меньше 64 px) */}
        <div className={cn("grid grid-cols-[1.35fr_1fr]", L.buttons)}>
          <span
            className={cn("flex items-center justify-center bg-kid-card font-bold shadow-[0_3px_0_rgba(91,52,28,0.16)]", L.button)}
          >
            <Volume2 className={cn("shrink-0", L.buttonIcon)} />
            {labels.listen}
          </span>
          <span
            className={cn(
              "flex items-center justify-center bg-[#5f6b2b] font-bold text-[#fff8f0] shadow-[0_3px_0_rgba(43,27,18,0.25)]",
              L.button,
            )}
          >
            <Check className={cn("shrink-0", L.buttonIcon)} strokeWidth={3} />
            {labels.done}
          </span>
        </div>
      </div>
    </div>
  );
}
