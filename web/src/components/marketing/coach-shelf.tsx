import Image from "next/image";
import type { CoachKey } from "@nuks/engine";
import { COACHES } from "@/lib/coaches";
import { cn } from "@/lib/utils";

/**
 * «Полка» с восемью войлочными зверушками-тренерами: две доски по четыре игрушки.
 * Высоты — в процентах от высоты полки, чтобы пропорции игрушек были как на листе референсов.
 * Все картинки — next/image с точными `sizes`; дышит только медвежонок-проводник (4 с, отключается при reduced motion).
 */
const ROWS: { key: CoachKey; height: number; lift?: number }[][] = [
  [
    { key: "bear", height: 100 },
    { key: "monkey", height: 98 },
    { key: "rabbit", height: 100 },
    { key: "fox", height: 86 },
  ],
  [
    { key: "turtle", height: 66 },
    { key: "hedgehog", height: 78 },
    { key: "owl", height: 84 },
    { key: "firefly", height: 58, lift: 22 },
  ],
];

export function CoachShelf({ caption, className }: { caption: string; className?: string }) {
  return (
    <figure className={cn("relative mx-auto w-full max-w-[34rem]", className)}>
      <div className="felt rounded-[2rem] bg-peach p-2.5 shadow-[0_28px_50px_-30px_rgba(91,52,28,0.55),inset_0_2px_0_rgba(255,255,255,0.55)] sm:p-3.5">
        <div className="rounded-[1.6rem] border-2 border-dashed border-[#e3ad84] px-3 pt-5 pb-3 sm:px-5 sm:pt-7">
          {ROWS.map((row, i) => (
            <div key={i} className={cn(i > 0 && "mt-5 sm:mt-7")}>
              <div className="flex h-[7.4rem] items-end justify-around gap-1 px-1 sm:h-[9.6rem] lg:h-[10.4rem]">
                {row.map(({ key, height, lift }) => {
                  const c = COACHES[key];
                  return (
                    <Image
                      key={key}
                      src={c.still}
                      width={c.width}
                      height={c.height}
                      alt={c.name}
                      sizes="(min-width: 1024px) 150px, (min-width: 640px) 130px, 92px"
                      draggable={false}
                      style={{ height: `${height}%`, translate: lift ? `0 -${lift}%` : undefined }}
                      className={cn(
                        "w-auto max-w-[27%] min-w-0 object-contain object-bottom drop-shadow-[0_6px_6px_rgba(91,52,28,0.22)] select-none",
                        key === "bear" && "animate-coach-breathe",
                      )}
                    />
                  );
                })}
              </div>
              {/* доска полки */}
              <div
                aria-hidden
                className="-mx-1 h-3.5 rounded-full bg-gradient-to-b from-[#cf9467] to-[#a9683f] shadow-[0_8px_12px_-6px_rgba(91,52,28,0.55),inset_0_1px_0_rgba(255,255,255,0.35)]"
              />
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mx-auto mt-4 max-w-sm text-center text-[15px] leading-snug text-muted-foreground">
        {caption}
      </figcaption>
    </figure>
  );
}
