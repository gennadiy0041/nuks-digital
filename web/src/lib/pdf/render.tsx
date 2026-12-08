import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import type { ReactElement } from "react";
import { ReportDocument } from "./document";
import { ensurePdfFonts } from "./fonts";
import type { PdfTranslate } from "./messages";
import type { ReportPdfData } from "./model";

/**
 * Рендер PDF-отчёта в Buffer (только Node: шрифты читаются с диска).
 * Данные — уже после проверки доступа (lib/pdf/access.ts) и сборки (lib/pdf/data.ts).
 */
export async function renderReportPdf(data: ReportPdfData, t: PdfTranslate): Promise<Buffer> {
  ensurePdfFonts();
  const doc = (<ReportDocument data={data} t={t} />) as ReactElement<DocumentProps>;
  return renderToBuffer(doc);
}
