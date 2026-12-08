import { cookies } from "next/headers";
import { LOCALE_COOKIE } from "@/i18n/config";
import { logAudit, logAuditFor } from "@/lib/audit";
import { resolveReportAccess } from "@/lib/pdf/access";
import { loadReportPdfData } from "@/lib/pdf/data";
import { pdfTranslator } from "@/lib/pdf/messages";
import {
  contentDisposition,
  isValidChildId,
  parseReportPdfParams,
  reportFileName,
  resolvePdfLocale,
} from "@/lib/pdf/params";
import { renderReportPdf } from "@/lib/pdf/render";

/**
 * GET /api/reports/<childId>?audience=parent|specialist&period=14|30|90|all[&lang=ru|kk|en] — PDF-отчёт о ребёнке.
 * Доступ проверяется здесь (lib/pdf/access.ts): специалист — по childScope, законный представитель — только
 * версия для родителя. Отозванное согласие останавливает обработку: новый документ не формируется (409).
 * Каждый выданный документ пишется в журнал (report.pdf) в центр ребёнка.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = "no-store, max-age=0";

function textResponse(status: number, message: string) {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": NO_STORE, "X-Robots-Tag": "noindex" },
  });
}

/**
 * Без своего HEAD Next отвечает на него через GET: документ рендерился бы, а в журнал попадала бы выдача,
 * которой не было (менеджеры загрузок и превью ссылок шлют HEAD).
 */
export function HEAD() {
  return new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": NO_STORE } });
}

export async function GET(request: Request, { params }: { params: Promise<{ childId: string }> }) {
  const { childId } = await params;
  const url = new URL(request.url);
  const parsed = parseReportPdfParams(url.searchParams);
  const locale = resolvePdfLocale(parsed.ok ? parsed.value.lang : null, (await cookies()).get(LOCALE_COOKIE)?.value);
  const t = await pdfTranslator(locale);

  if (!parsed.ok) return textResponse(400, t("errors.badRequest"));
  if (!isValidChildId(childId)) return textResponse(404, t("errors.notFound"));
  const { audience, period } = parsed.value;

  const access = await resolveReportAccess(childId, audience);
  if (!access.ok) return textResponse(access.status, t(access.status === 401 ? "errors.unauthorized" : "errors.notFound"));
  const { child, centerName } = access;
  if (child.status === "stopped") return textResponse(409, t("errors.stopped"));

  try {
    const data = await loadReportPdfData({
      audience,
      child,
      centerName,
      period,
      locale,
      specialistCtx: access.by === "specialist" ? access.ctx : null,
    });
    const pdf = await renderReportPdf(data, t);

    const payload = { audience, period: String(period), locale, by: access.by };
    if (access.by === "specialist") {
      await logAudit(access.ctx, "report.pdf", { childId: child.id, payload });
    } else {
      await logAuditFor({ organizationId: child.organizationId, actorId: access.parent.user.id }, "report.pdf", {
        childId: child.id,
        payload,
      });
    }

    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition(reportFileName(child.displayName, new Date(data.generatedAt))),
        "Content-Length": String(pdf.length),
        "Cache-Control": NO_STORE,
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (error) {
    console.error("[pdf] report failed", { childId: child.id, audience, error });
    return textResponse(500, t("errors.failed"));
  }
}
