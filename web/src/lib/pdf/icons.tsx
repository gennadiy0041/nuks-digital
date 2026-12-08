import { Circle, Line, Path, Rect, Svg } from "@react-pdf/renderer";

/**
 * Иконки PDF-отчёта — те же контуры Lucide (ISC), что у разделов отчёта в кабинете: шаги, солнце, росток, пауза,
 * дом, лист. Рисуются векторно, без шрифтов-символов (в Noto Sans нет пиктограмм).
 */
export type PdfIconName = "footprints" | "sun" | "sprout" | "pause" | "home" | "leaf" | "chart" | "list" | "bot" | "stop";

type Shape =
  | { t: "path"; d: string }
  | { t: "circle"; cx: number; cy: number; r: number }
  | { t: "line"; x1: number; y1: number; x2: number; y2: number }
  | { t: "rect"; x: number; y: number; width: number; height: number; rx: number };

const p = (d: string): Shape => ({ t: "path", d });

const ICONS: Record<PdfIconName, Shape[]> = {
  footprints: [
    p("M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"),
    p("M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"),
    p("M16 17h4"),
    p("M4 13h4"),
  ],
  sun: [
    { t: "circle", cx: 12, cy: 12, r: 4 },
    p("M12 2v2"),
    p("M12 20v2"),
    p("m4.93 4.93 1.41 1.41"),
    p("m17.66 17.66 1.41 1.41"),
    p("M2 12h2"),
    p("M20 12h2"),
    p("m6.34 17.66-1.41 1.41"),
    p("m19.07 4.93-1.41 1.41"),
  ],
  sprout: [
    p("M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3"),
    p("M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4"),
    p("M5 21h14"),
  ],
  pause: [
    { t: "circle", cx: 12, cy: 12, r: 10 },
    { t: "line", x1: 10, y1: 15, x2: 10, y2: 9 },
    { t: "line", x1: 14, y1: 15, x2: 14, y2: 9 },
  ],
  home: [
    p("M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"),
    p("M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"),
  ],
  leaf: [
    p("M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"),
    p("M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"),
  ],
  chart: [p("M3 3v16a2 2 0 0 0 2 2h16"), p("M18 17V9"), p("M13 17V5"), p("M8 17v-3")],
  list: [p("M13 5h8"), p("M13 12h8"), p("M13 19h8"), p("m3 17 2 2 4-4"), p("m3 7 2 2 4-4")],
  bot: [
    p("M12 8V4H8"),
    { t: "rect", x: 4, y: 8, width: 16, height: 12, rx: 2 },
    p("M2 14h2"),
    p("M20 14h2"),
    p("M15 13v2"),
    p("M9 13v2"),
  ],
  stop: [
    p("M10 15V9"),
    p("M14 15V9"),
    p(
      "M2.586 16.726A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2h6.624a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586z",
    ),
  ],
};

export function PdfIcon({ name, size = 12, color }: { name: PdfIconName; size?: number; color: string }) {
  const stroke = { stroke: color, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {ICONS[name].map((s, i) => {
        switch (s.t) {
          case "path":
            return <Path key={i} d={s.d} {...stroke} />;
          case "circle":
            return <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} {...stroke} />;
          case "line":
            return <Line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} {...stroke} />;
          case "rect":
            return <Rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} {...stroke} />;
        }
      })}
    </Svg>
  );
}
