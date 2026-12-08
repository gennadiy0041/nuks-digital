import { existsSync } from "node:fs";
import path from "node:path";
import { Font } from "@react-pdf/renderer";

/**
 * Шрифт PDF-отчётов: Noto Sans (SIL OFL 1.1, web/assets/fonts) — кириллица с казахскими буквами Ә Ғ Қ Ң Ө Ұ Ү Һ І.
 * Встроенные шрифты PDF (Helvetica и др.) кириллицы не содержат.
 * Путь от process.cwd(): next dev / next start запускаются из web/, standalone-сервер (Docker) делает chdir в свою
 * папку web/, куда шрифты попадают через outputFileTracingIncludes в next.config.ts. Поэтому обращения к диску здесь
 * помечены turbopackIgnore: иначе статический анализ Turbopack втягивал бы в трассировку маршрута весь проект.
 */
export const PDF_FONT_FAMILY = "NotoSans";

export function pdfFontFiles(): { regular: string; bold: string } {
  return {
    regular: path.join(process.cwd(), "assets/fonts/NotoSans-Regular.ttf"),
    bold: path.join(process.cwd(), "assets/fonts/NotoSans-Bold.ttf"),
  };
}

/** Регистрирует шрифты один раз на процесс (хранилище Font в @react-pdf общее; повторная регистрация плодит дубли). */
export function ensurePdfFonts(): void {
  if (Font.getRegisteredFontFamilies().includes(PDF_FONT_FAMILY)) return;
  const { regular, bold } = pdfFontFiles();
  for (const file of [regular, bold]) {
    if (!existsSync(/*turbopackIgnore: true*/ file)) {
      throw new Error(`PDF: не найден шрифт ${file} (web/assets/fonts; для standalone — outputFileTracingIncludes)`);
    }
  }
  Font.register({
    family: PDF_FONT_FAMILY,
    fonts: [
      { src: regular, fontWeight: 400 },
      { src: bold, fontWeight: 700 },
    ],
  });
  // Переносы по умолчанию — английские правила: русские и казахские слова рвались бы в случайных местах.
  // Без переносов слово целиком уходит на следующую строку.
  Font.registerHyphenationCallback((word) => [word]);
}
