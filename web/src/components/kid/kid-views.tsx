"use client";

import type { CoachKey } from "@nuks/engine";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { CoachImage } from "@/components/coach-image";
import { coachName } from "@/lib/coaches";
import { sounds } from "@/lib/kid/sounds";
import type { KidLang, KidReward } from "@/lib/kid/types";
import { voice } from "@/lib/voice";
import { cn } from "@/lib/utils";
import { BadgeArt, StarIcon } from "./kid-icons";
import { useFocusOnMount } from "./use-kid-focus";

/** Стартовый экран: любимый тренер мягко подпрыгивает, «Привет, <имя>!» и одна огромная кнопка «Начать». */
export function KidStart({ name, coach, onStart }: { name: string; coach: CoachKey; onStart: () => void }) {
  const t = useTranslations("kid.start");
  const locale = useLocale();
  return (
    <div className="kid-fade absolute inset-0 flex flex-col items-center justify-center gap-[3vh] px-6 pt-[calc(max(env(safe-area-inset-top),12px)+56px)] pb-[max(env(safe-area-inset-bottom),24px)] landscape:flex-row landscape:gap-[6vw]">
      <div
        className="animate-coach-hop relative w-[min(58vw,38vh,340px)] landscape:w-[min(30vw,58vh,400px)]"
        role="img"
        aria-label={t("coachLabel", { coach: coachName(coach, locale) })}
      >
        <div aria-hidden className="absolute inset-x-[8%] bottom-0 h-[16%] rounded-[50%] bg-[#e9bd95]/60 blur-md" />
        <CoachImage coach={coach} breathe priority alt="" sizes="(orientation: landscape) 30vw, 58vw" className="relative" />
      </div>
      <div className="flex flex-col items-center gap-5 text-center landscape:items-start landscape:text-left">
        <h1 className="kid-fade-up font-display text-[clamp(2.2rem,4.5vw+1rem,4.4rem)] leading-[1.05] font-bold text-balance">
          {t("hello", { name })}
        </h1>
        <p className="kid-fade-up text-[clamp(1.2rem,1vw+1rem,1.7rem)] font-medium text-kid-ink/70">{t("subtitle")}</p>
        <button
          type="button"
          data-testid="kid-start"
          onClick={onStart}
          className="kid-btn kid-btn-primary mt-2 min-h-28 min-w-[min(80vw,340px)] px-14 text-[clamp(2.1rem,3vw+1.2rem,3rem)]"
        >
          {t("start")}
        </button>
      </div>
    </div>
  );
}

/** Похвала после «Готово!»: тренер радуется, звёздочка и короткая фраза (без оценок). */
export function KidCheer({ coach, text, voiceKey, lang }: { coach: CoachKey; text: string; voiceKey: string; lang: KidLang }) {
  const locale = useLocale();
  useEffect(() => {
    void voice.speak(text, { lang, key: voiceKey });
  }, [text, voiceKey, lang]);
  return (
    <div
      data-testid="kid-cheer"
      className="kid-fade absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 pt-16 landscape:flex-row landscape:gap-[5vw]"
    >
      <div className="relative w-[min(52vw,36vh,320px)] landscape:w-[min(28vw,54vh,360px)]">
        <div aria-hidden className="kid-halo absolute -inset-[10%] rounded-full bg-[radial-gradient(closest-side,#fff3dc,rgba(255,243,220,0))]" />
        <div className="animate-coach-hop relative">
          <CoachImage coach={coach} alt={coachName(coach, locale)} sizes="(orientation: landscape) 28vw, 52vw" />
        </div>
      </div>
      <div className="flex flex-col items-center gap-3">
        <StarIcon size={112} className="kid-star-in drop-shadow-[0_6px_10px_rgb(120_70_40/0.25)]" />
        <p role="status" className="kid-pop font-display text-[clamp(2.6rem,5vw+1rem,4.8rem)] font-bold text-[#a8533a]">
          {text}
        </p>
      </div>
    </div>
  );
}

function Stars({ count }: { count: number }) {
  const shown = Math.min(count, 10);
  return (
    <div className="flex max-w-[min(92vw,640px)] flex-wrap items-center justify-center gap-1.5 landscape:justify-start">
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className="block size-[clamp(44px,7vw,72px)] [@media(max-height:500px)]:size-9">
          <StarIcon
            size="100%"
            className="kid-star-in drop-shadow-[0_4px_6px_rgb(120_70_40/0.2)]"
            style={{ animationDelay: `${0.15 + i * 0.12}s` }}
          />
        </span>
      ))}
    </div>
  );
}

function Reward({ reward, chime }: { reward: KidReward; chime: boolean }) {
  const t = useTranslations("kid.finish");
  useEffect(() => {
    if (chime) sounds.success();
  }, [chime]);
  return (
    <div className="kid-pop mt-2 flex w-full max-w-[560px] flex-col gap-4 [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:gap-2">
      <div className="kid-card relative flex items-center gap-4 px-5 py-4 text-left [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:py-2">
        <div className="grid size-16 shrink-0 place-items-center rounded-full bg-[#fbecc9] font-display text-xl font-bold text-[#8a5a12] [@media(max-height:500px)]:size-12">
          {reward.level + 1}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-display text-[clamp(1.6rem,2vw+1rem,2.2rem)] font-bold text-[#8a5a12] [@media(max-height:500px)]:text-[1.35rem]">
              {t("xp", { xp: reward.xpGained })}
            </span>
            <span className="text-base font-semibold text-kid-ink/70">{t("level", { name: reward.levelName })}</span>
          </p>
          <div
            className="mt-2 h-4 overflow-hidden rounded-full bg-[#f1dfca] [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:h-3"
            role="progressbar"
            aria-label={reward.nextLevelName ? t("toNext", { name: reward.nextLevelName }) : t("maxLevel")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(reward.progress * 100)}
          >
            <div className="h-full rounded-full bg-[#e0a43c]" style={{ width: `${Math.max(6, Math.round(reward.progress * 100))}%` }} />
          </div>
          <p className="mt-1 text-sm font-medium text-kid-ink/65">
            {reward.nextLevelName ? t("toNext", { name: reward.nextLevelName }) : t("maxLevel")}
          </p>
        </div>
      </div>
      {reward.badges.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3 text-left [@media(max-height:500px)]:gap-2">
          {reward.badges.map((b, i) => (
            <li
              key={b.key}
              className="kid-card kid-pop flex items-center gap-3 px-4 py-3 [@media(max-height:500px)]:py-1.5"
              style={{ animationDelay: `${0.3 + i * 0.15}s` }}
            >
              <BadgeArt index={i} className="size-14 shrink-0 [@media(max-height:500px)]:size-10" />
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wide text-kid-ink/60 uppercase">{t("badgeNew")}</p>
                <p className="font-display text-lg leading-tight font-bold">{b.name}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Финиш: тренер празднует, звёздочки за станции, «Маршрут пройден!»; после завершения занятия — XP, уровень, значки. */
export function KidFinish({
  coach,
  stars,
  reward,
  lang,
}: {
  coach: CoachKey;
  stars: number;
  reward: KidReward | null;
  lang: KidLang;
}) {
  const t = useTranslations("kid.finish");
  const tv = useTranslations("kid.voice");
  const locale = useLocale();
  const phrase = tv("finish");
  // Награды пришли позже (специалист завершил занятие) — отдельный мягкий звоночек.
  const [rewardAtStart] = useState(reward !== null);
  useEffect(() => {
    sounds.success();
    void voice.speak(phrase, { lang, key: "kid.finish" });
  }, [phrase, lang]);

  return (
    <div data-testid="kid-finish" className="kid-fade absolute inset-0 overflow-y-auto">
      <div className="flex min-h-full flex-col items-center justify-center gap-5 px-6 pt-[calc(max(env(safe-area-inset-top),12px)+60px)] pb-[max(env(safe-area-inset-bottom),24px)] landscape:flex-row landscape:gap-[5vw] [@media(max-height:500px)]:pt-[calc(max(env(safe-area-inset-top),6px)+16px)] [@media(max-height:500px)]:pb-[max(env(safe-area-inset-bottom),10px)]">
        <div className="relative w-[min(50vw,32vh,300px)] shrink-0 landscape:w-[min(26vw,50vh,360px)] [@media(max-height:500px)]:w-[min(22vw,40vh)]">
          <div aria-hidden className="kid-halo absolute -inset-[8%] rounded-full bg-[radial-gradient(closest-side,#fff3dc,rgba(255,243,220,0))]" />
          <div className="animate-coach-hop relative">
            <CoachImage coach={coach} priority alt={coachName(coach, locale)} sizes="(orientation: landscape) 26vw, 50vw" />
          </div>
        </div>
        <div className="flex w-full max-w-[600px] flex-col items-center gap-4 text-center landscape:items-start landscape:text-left [@media(max-height:500px)]:gap-2">
          <h1 className="kid-fade-up font-display text-[clamp(2.2rem,4vw+1rem,4rem)] leading-[1.05] font-bold [@media(max-height:500px)]:text-[1.8rem]">{t("title")}</h1>
          {stars > 0 && <Stars count={stars} />}
          <p className="sr-only">{t("starsLabel", { count: stars })}</p>
          {reward && <Reward reward={reward} chime={!rewardAtStart} />}
        </div>
      </div>
    </div>
  );
}

/** Ссылка устарела: занятие закончилось или отменено. Взрослый может ввести новый код. */
export function KidClosed({ onEnterCode }: { onEnterCode: () => void }) {
  const t = useTranslations("kid.closed");
  const locale = useLocale();
  const buttonRef = useRef<HTMLButtonElement>(null);
  useFocusOnMount(buttonRef);
  return (
    <div className="kid-fade absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 text-center">
      <div className={cn("w-[min(46vw,30vh,240px)]")}>
        <CoachImage coach="owl" alt={coachName("owl", locale)} priority sizes="240px" />
      </div>
      <h1 className="font-display text-[clamp(1.8rem,3vw+1rem,3rem)] leading-tight font-bold text-balance">{t("title")}</h1>
      <p className="max-w-md text-xl text-kid-ink/75">{t("text")}</p>
      <button ref={buttonRef} type="button" onClick={onEnterCode} className="kid-btn kid-btn-soft min-h-16 px-10 text-xl">
        {t("enterCode")}
      </button>
    </div>
  );
}
