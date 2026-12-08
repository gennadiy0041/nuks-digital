import type { SVGProps } from "react";
import type { KidSlot } from "@/lib/kid/types";

/**
 * Рисунки детского режима: мягкие округлые формы «из войлока», тёплые цвета, без мелких деталей.
 * Все декоративные — aria-hidden; смысл передаёт подпись рядом или aria-label кнопки.
 */

type IconProps = SVGProps<SVGSVGElement> & { size?: number | string };

function starPoints(cx: number, cy: number, outer: number, inner: number, n = 5): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / n) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
}

const STAR_OUTER = starPoints(50, 53, 44, 20);
const STAR_INNER = starPoints(50, 53, 30, 13.5);

export function StarIcon({ size = 40, filled = true, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden {...props}>
      <polygon
        points={STAR_OUTER}
        fill={filled ? "#eaa93a" : "#f3e3cf"}
        stroke={filled ? "#c98626" : "#dcc3a6"}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      {filled && <polygon points={STAR_INNER} fill="#f6c868" opacity="0.75" />}
      <polygon
        points={STAR_INNER}
        fill="none"
        stroke={filled ? "#fff3d6" : "#e8d5bd"}
        strokeWidth="2"
        strokeDasharray="4 4"
        strokeLinejoin="round"
        opacity="0.8"
      />
    </svg>
  );
}

function Footprints() {
  return (
    <g>
      <ellipse cx="36" cy="58" rx="11" ry="17" />
      <circle cx="30" cy="35" r="4" />
      <circle cx="37" cy="33" r="4.2" />
      <circle cx="44" cy="36" r="3.6" />
      <ellipse cx="64" cy="46" rx="11" ry="17" />
      <circle cx="58" cy="23" r="4" />
      <circle cx="65" cy="21" r="4.2" />
      <circle cx="72" cy="24" r="3.6" />
    </g>
  );
}

function Hand() {
  return (
    <g>
      <rect x="31" y="44" width="38" height="36" rx="16" />
      <rect x="31" y="20" width="9" height="34" rx="4.5" />
      <rect x="42" y="15" width="9" height="36" rx="4.5" />
      <rect x="53" y="17" width="9" height="34" rx="4.5" />
      <rect x="63.5" y="25" width="8.5" height="28" rx="4.25" />
      <rect x="18" y="47" width="9" height="24" rx="4.5" transform="rotate(-35 22 59)" />
    </g>
  );
}

function Sparkle() {
  return (
    <g>
      <path d="M50 12 C 53 36 60 44 84 50 C 60 56 53 64 50 88 C 47 64 40 56 16 50 C 40 44 47 36 50 12 Z" />
      <circle cx="78" cy="22" r="5" />
      <circle cx="24" cy="78" r="4" />
    </g>
  );
}

function Balloon() {
  return (
    <g>
      <ellipse cx="50" cy="40" rx="22" ry="26" />
      <path d="M45 66 L55 66 L50 72 Z" />
      <path d="M50 72 C 44 80 56 84 48 94" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

/** Значок станции по слоту: движение / за столом / игра / спокойное завершение. */
export function SlotIcon({ slot, size = 40, ...props }: IconProps & { slot: KidSlot }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} fill="currentColor" aria-hidden {...props}>
      {slot === "move" ? <Footprints /> : slot === "table" ? <Hand /> : slot === "game" ? <Sparkle /> : <Balloon />}
    </svg>
  );
}

/** Солнышко «Зоркого глаза». smiling — широкая улыбка после верного нажатия. */
export function SunArt({ smiling = false, ...props }: SVGProps<SVGSVGElement> & { smiling?: boolean }) {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg viewBox="0 0 200 200" aria-hidden {...props}>
      <defs>
        <radialGradient id="kid-sun-body" cx="42%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#ffd77a" />
          <stop offset="70%" stopColor="#f2ae3d" />
          <stop offset="100%" stopColor="#e3922c" />
        </radialGradient>
      </defs>
      {rays.map((deg) => (
        <rect
          key={deg}
          x="92"
          y="6"
          width="16"
          height="34"
          rx="8"
          fill="#f0a63a"
          transform={`rotate(${deg} 100 100)`}
        />
      ))}
      <circle cx="100" cy="100" r="62" fill="url(#kid-sun-body)" />
      <circle cx="100" cy="100" r="54" fill="none" stroke="#fff2cc" strokeWidth="3" strokeDasharray="6 7" opacity="0.7" />
      <ellipse cx="80" cy="92" rx="6" ry="8" fill="#5a3418" />
      <ellipse cx="120" cy="92" rx="6" ry="8" fill="#5a3418" />
      <circle cx="82" cy="89" r="2" fill="#fff" />
      <circle cx="122" cy="89" r="2" fill="#fff" />
      <circle cx="70" cy="112" r="8" fill="#ef8f6a" opacity="0.55" />
      <circle cx="130" cy="112" r="8" fill="#ef8f6a" opacity="0.55" />
      {smiling ? (
        <path d="M78 112 Q100 138 122 112 Q100 124 78 112 Z" fill="#8a3f1e" stroke="#8a3f1e" strokeWidth="4" strokeLinejoin="round" />
      ) : (
        <path d="M86 116 Q100 126 114 116" fill="none" stroke="#5a3418" strokeWidth="5" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** Облачко: нейтральное, без лица. */
export function CloudArt(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 220 150" aria-hidden {...props}>
      <path
        d="M52 124 C 22 124 12 96 30 80 C 24 54 52 38 74 50 C 82 24 122 16 140 40 C 162 26 196 44 190 72 C 214 82 208 124 178 124 Z"
        fill="#dfe7ef"
        stroke="#c3d0dc"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="M60 112 C 40 112 34 96 46 88"
        fill="none"
        stroke="#ffffff"
        strokeWidth="6"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path d="M62 118 L176 118" stroke="#c9d6e2" strokeWidth="4" strokeDasharray="7 7" strokeLinecap="round" />
    </svg>
  );
}

/** Маленький светлячок для поля «Светлячков». */
export function FireflyArt(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden {...props}>
      <ellipse cx="38" cy="34" rx="16" ry="11" fill="#e8f4f6" opacity="0.85" transform="rotate(-25 38 34)" />
      <ellipse cx="62" cy="32" rx="16" ry="11" fill="#e8f4f6" opacity="0.85" transform="rotate(25 62 32)" />
      <ellipse cx="50" cy="66" rx="17" ry="20" fill="#ffd25e" />
      <ellipse cx="50" cy="70" rx="11" ry="13" fill="#fff1b8" />
      <circle cx="50" cy="40" r="15" fill="#2f6f78" />
      <circle cx="44" cy="38" r="3.2" fill="#14262a" />
      <circle cx="56" cy="38" r="3.2" fill="#14262a" />
      <circle cx="45" cy="37" r="1.1" fill="#fff" />
      <circle cx="57" cy="37" r="1.1" fill="#fff" />
      <path d="M45 46 Q50 50 55 46" fill="none" stroke="#14262a" strokeWidth="2" strokeLinecap="round" />
      <path d="M43 27 Q38 14 32 12" fill="none" stroke="#2f6f78" strokeWidth="3" strokeLinecap="round" />
      <path d="M57 27 Q62 14 68 12" fill="none" stroke="#2f6f78" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Значок-медаль для наград. */
export function BadgeArt({ index = 0, ...props }: SVGProps<SVGSVGElement> & { index?: number }) {
  const palette = ["#56708f", "#6e7a33", "#a8533a", "#2f7f76", "#b8841c", "#7e5a8c", "#b8532a", "#3f5875"];
  const color = palette[index % palette.length] ?? "#56708f";
  return (
    <svg viewBox="0 0 100 100" aria-hidden {...props}>
      <path d="M30 6 L44 40 L34 44 L22 12 Z" fill="#d9a034" />
      <path d="M70 6 L56 40 L66 44 L78 12 Z" fill="#c98626" />
      <circle cx="50" cy="62" r="32" fill={color} />
      <circle cx="50" cy="62" r="25" fill="none" stroke="#fff6ea" strokeWidth="2.5" strokeDasharray="5 5" opacity="0.8" />
      <polygon points={starPoints(50, 63, 16, 7.5)} fill="#fff6ea" />
    </svg>
  );
}
