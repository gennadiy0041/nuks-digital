"use client";

import type { CoachKey } from "@nuks/engine";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { CoachImage } from "@/components/coach-image";
import type { KidStation } from "@/lib/kid/types";
import { cn } from "@/lib/utils";
import { SlotIcon, StarIcon } from "./kid-icons";
import { useFocusOnMount } from "./use-kid-focus";

interface Point {
  x: number;
  y: number;
}

interface Layout {
  points: Point[];
  /** диаметр обычной станции */
  d: number;
  /** диаметр текущей станции (с тренером) */
  dc: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Станции «змейкой»: в альбомной ориентации — слева направо, в портретной — сверху вниз. */
function computeLayout(n: number, w: number, h: number): Layout {
  if (n <= 0 || w <= 0 || h <= 0) return { points: [], d: 0, dc: 0 };
  if (w >= h) {
    const d = clamp(Math.min((w / n) * 0.56, h * 0.3), 56, 124);
    const dc = Math.min(d * 1.32, h * 0.46);
    const mx = dc / 2 + 10;
    const amp = clamp(h * 0.2, 0, Math.max(0, h / 2 - dc / 2 - 6));
    return {
      d,
      dc,
      points: Array.from({ length: n }, (_, i) => ({
        x: n === 1 ? w / 2 : mx + (i * (w - 2 * mx)) / (n - 1),
        y: h / 2 + (n === 1 ? 0 : i % 2 === 0 ? amp : -amp),
      })),
    };
  }
  const d = clamp(Math.min((h / n) * 0.7, w * 0.27), 56, 116);
  const dc = Math.min(d * 1.32, w * 0.4);
  const my = dc / 2 + 8;
  const amp = clamp(w * 0.2, 0, Math.max(0, w / 2 - dc / 2 - 6));
  return {
    d,
    dc,
    points: Array.from({ length: n }, (_, i) => ({
      x: w / 2 + (n === 1 ? 0 : i % 2 === 0 ? -amp : amp),
      y: n === 1 ? h / 2 : my + (i * (h - 2 * my)) / (n - 1),
    })),
  };
}

/** Извилистая дорожка: S-образные кривые с касательными вдоль маршрута (по горизонтали или вертикали). */
function windingPath(pts: Point[], vertical: boolean): string {
  const first = pts[0];
  if (!first || pts.length < 2) return "";
  const f = (n: number) => n.toFixed(1);
  let d = `M ${f(first.x)} ${f(first.y)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const k = 0.62;
    const c1 = vertical ? { x: p1.x, y: p1.y + (p2.y - p1.y) * k } : { x: p1.x + (p2.x - p1.x) * k, y: p1.y };
    const c2 = vertical ? { x: p2.x, y: p2.y - (p2.y - p1.y) * k } : { x: p2.x - (p2.x - p1.x) * k, y: p2.y };
    d += ` C ${f(c1.x)} ${f(c1.y)}, ${f(c2.x)} ${f(c2.y)}, ${f(p2.x)} ${f(p2.y)}`;
  }
  return d;
}

/**
 * Карта маршрута «Станция N из M»: спокойная дорожка с крупными станциями.
 * Пройденные — со звёздочкой, текущая — с любимым тренером ребёнка, впереди — пунктирные. Ничего не мигает.
 */
export function KidMap({
  stations,
  current,
  coach,
  onGo,
}: {
  stations: KidStation[];
  current: number | null;
  coach: CoachKey;
  onGo: () => void;
}) {
  const t = useTranslations("kid.map");
  const box = useRef<HTMLDivElement>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const currentIdx = stations.findIndex((s) => s.position === current);
  useFocusOnMount(goRef, currentIdx >= 0);
  const n = stations.length;
  const layout = size ? computeLayout(n, size.w, size.h) : null;
  const vertical = !!size && size.h > size.w;
  const road = layout ? windingPath(layout.points, vertical) : "";
  const walked = layout && currentIdx > 0 ? windingPath(layout.points.slice(0, currentIdx + 1), vertical) : "";

  return (
    <div className="kid-fade absolute inset-0 flex flex-col px-3 pt-[calc(max(env(safe-area-inset-top),12px)+64px)] pb-[max(env(safe-area-inset-bottom),16px)] sm:px-6">
      <div ref={box} className="relative min-h-0 flex-1" data-testid="kid-map">
        {layout && (
          <>
            <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
              <path d={road} fill="none" stroke="#efc9a6" strokeWidth={layout.d * 0.46} strokeLinecap="round" strokeLinejoin="round" />
              <path d={road} fill="none" stroke="#fbe9d7" strokeWidth={layout.d * 0.3} strokeLinecap="round" strokeLinejoin="round" />
              {walked && (
                <path d={walked} fill="none" stroke="#f3cf8f" strokeWidth={layout.d * 0.3} strokeLinecap="round" strokeLinejoin="round" />
              )}
              <path
                d={road}
                fill="none"
                stroke="#c98a5e"
                strokeWidth="4"
                strokeDasharray="1 16"
                strokeLinecap="round"
                opacity="0.7"
              />
            </svg>
            <ol aria-label={t("title")} className="absolute inset-0">
              {stations.map((s, i) => {
                const p = layout.points[i];
                if (!p) return null;
                const isCurrent = i === currentIdx;
                const dd = isCurrent ? layout.dc : layout.d;
                const status = isCurrent ? t("statusCurrent") : s.done ? t("statusDone") : t("statusPending");
                const label = t("stationLabel", { n: i + 1, name: s.name, status });
                return (
                  <li
                    key={s.position}
                    className="absolute"
                    style={{ left: p.x - dd / 2, top: p.y - dd / 2, width: dd, height: dd }}
                  >
                    {isCurrent ? (
                      <button
                        type="button"
                        onClick={onGo}
                        aria-label={label}
                        className="group relative block size-full rounded-full"
                      >
                        <span aria-hidden className="kid-halo absolute -inset-[14%] rounded-full bg-[radial-gradient(closest-side,#fff3dc,rgba(255,243,220,0))]" />
                        <span className="absolute inset-0 overflow-hidden rounded-full border-[6px] border-[#56708f] bg-[#fff6ea] shadow-[0_8px_22px_rgb(63_88_117/0.28)]">
                          <span className="absolute inset-[8%] block">
                            <CoachImage coach={coach} variant="avatar" sizes="160px" alt="" className="h-full w-full object-contain" />
                          </span>
                        </span>
                        <span
                          aria-hidden
                          className="absolute -right-[4%] -bottom-[4%] grid size-[36%] place-items-center rounded-full border-[3px] border-[#fff6ea] bg-[#56708f] text-[#fff6ea]"
                        >
                          <SlotIcon slot={s.slot} size="62%" />
                        </span>
                      </button>
                    ) : (
                      <div
                        role="img"
                        aria-label={label}
                        className={cn(
                          "relative grid size-full place-items-center rounded-full",
                          s.done
                            ? "border-[5px] border-[#e0a43c] bg-[#fff6ea] text-[#9a6a3a] shadow-[0_6px_16px_rgb(120_70_40/0.16)]"
                            : "border-[4px] border-dashed border-[#d6ab88] bg-[#fbe9d7] text-[#b48563]",
                        )}
                      >
                        <SlotIcon slot={s.slot} size="54%" />
                        {s.done && (
                          <StarIcon size="46%" className="kid-star-in absolute -top-[14%] -right-[12%] drop-shadow-[0_3px_4px_rgb(120_70_40/0.25)]" />
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>
      <div className="flex shrink-0 justify-center pt-3">
        <button
          ref={goRef}
          type="button"
          data-testid="kid-go"
          onClick={onGo}
          disabled={currentIdx < 0}
          className="kid-btn kid-btn-primary min-h-24 min-w-[min(78vw,360px)] px-12 text-[clamp(1.9rem,4.2vw,2.6rem)]"
        >
          {t("go")}
        </button>
      </div>
    </div>
  );
}
