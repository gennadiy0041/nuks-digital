"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Петля-видео зверушки для задания домой: без звука, по кругу, прямо на странице (playsInline).
 * Грузится лениво: до появления на экране — только постер; при prefers-reduced-motion не стартует сама.
 * Кнопка «Пауза / Включить» — движущийся контент дольше 5 секунд должен останавливаться (WCAG 2.2.2).
 */
export function CoachLoop({
  mp4,
  webm,
  poster,
  label,
  className,
}: {
  mp4?: string;
  webm?: string;
  poster?: string;
  /** «Обезьянка показывает упражнение „Кулак — ребро — ладонь“». */
  label: string;
  className?: string;
}) {
  const t = useTranslations("parent.view.home.video");
  const ref = useRef<HTMLVideoElement>(null);
  const userPaused = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting && !userPaused.current) video.play().catch(() => {});
        else if (!entry.isIntersecting) video.pause();
      },
      { threshold: 0.35 },
    );
    io.observe(video);
    return () => io.disconnect();
  }, []);

  function toggle() {
    const video = ref.current;
    if (!video) return;
    if (video.paused) {
      userPaused.current = false;
      video.play().catch(() => {});
    } else {
      userPaused.current = true;
      video.pause();
    }
  }

  return (
    <div className={cn("relative overflow-hidden rounded-2xl bg-kid-card", className)}>
      <video
        ref={ref}
        className="aspect-square h-auto w-full object-contain"
        muted
        loop
        playsInline
        preload="none"
        poster={poster}
        aria-label={label}
        disablePictureInPicture
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      >
        {webm && <source src={webm} type="video/webm" />}
        {mp4 && <source src={mp4} type="video/mp4" />}
      </video>
      <button
        type="button"
        onClick={toggle}
        aria-label={`${playing ? t("pause") : t("play")}: ${label}`}
        className="absolute right-3 bottom-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-card/95 px-4 text-sm font-semibold text-foreground shadow-md ring-1 ring-border transition-colors hover:bg-card"
      >
        {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4 fill-current" aria-hidden />}
        <span aria-hidden>{playing ? t("pause") : t("play")}</span>
      </button>
    </div>
  );
}
