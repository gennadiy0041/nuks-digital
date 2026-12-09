import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Eye } from "lucide-react";
import { getLocale } from "next-intl/server";
import { toLang } from "@/components/lesson/format";
import { getParentT, ParentIntlScope } from "@/components/parent/intl";
import { ParentChildView } from "@/components/parent/parent-child-view";
import { requireAuth } from "@/lib/auth/context";
import { getAccessibleChild } from "@/lib/dal/access";
import { logChildView } from "@/lib/dal/lessons";
import { loadParentChildView } from "@/lib/dal/parents";
import { parseReportPeriod } from "@/lib/dal/reports";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getParentT("meta");
  return { title: t("preview") };
}

/**
 * «Так видит родитель»: тот же компонент экрана ребёнка, что в кабинете родителя (ParentChildView), в рамке
 * «предпросмотр». Только чтение: кнопки неактивны. Доступ — getAccessibleChild; открытие пишется в журнал.
 */
export default async function FamilyPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireAuth();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const child = await getAccessibleChild(ctx, id);
  const period = parseReportPeriod(sp.period);
  const now = new Date();
  const lang = toLang(await getLocale());
  const [data, t] = await Promise.all([loadParentChildView(child, ctx.org.name, period, now, lang), getParentT("family.preview")]);
  await logChildView(ctx, child.id, "family.preview", { period: String(period) });

  return (
    <ParentIntlScope namespaces={["common", "parent.common", "parent.view"]}>
      <div className="space-y-4">
        <Link
          href={`/app/children/${child.id}/family`}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl text-[15px] font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t("back")}
        </Link>

        <section
          aria-labelledby="parent-preview-title"
          data-testid="family-preview"
          data-tour="parent-view"
          className="mx-auto max-w-3xl rounded-[2rem] border-2 border-dashed border-ai/40 bg-ai-soft/40 p-2 sm:p-4"
        >
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-2 pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ai px-3 py-1 text-xs font-bold tracking-wide text-white uppercase">
              <Eye className="size-3.5" aria-hidden />
              {t("badge")}
            </span>
            <h2 id="parent-preview-title" className="font-semibold">
              {t("title")}
            </h2>
            <p className="w-full text-sm text-muted-foreground">{t("frameNote")}</p>
          </div>
          <div className="rounded-[1.6rem] bg-background p-3 sm:p-5">
            <ParentChildView
              data={data}
              mode="preview"
              basePath={`/app/children/${child.id}/family/preview`}
              signer={null}
              now={now}
            />
          </div>
        </section>
      </div>
    </ParentIntlScope>
  );
}
