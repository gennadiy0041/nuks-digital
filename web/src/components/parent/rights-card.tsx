import { CircleCheck, CircleX, Download, FolderLock, Hourglass, Trash2 } from "lucide-react";
import { DataRequestButton } from "@/components/parent/data-request-button";
import { getParentT } from "@/components/parent/intl";
import { DATA_REQUEST_TYPES } from "@/components/parent/rules";
import { Heading, ParentSection, type HeadingBase } from "@/components/parent/section";
import { getAppLocale } from "@/i18n/locale";
import type { DataRequestView } from "@/lib/dal/data-requests";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** «Мои права на данные»: запрос выгрузки или удаления (не больше одного открытого на тип) и история запросов. */
export async function RightsCard({
  childId,
  childName,
  centerName,
  requests,
  base,
  preview,
  now,
}: {
  childId: string;
  childName: string;
  centerName: string;
  requests: DataRequestView[];
  base: HeadingBase;
  preview: boolean;
  now: Date;
}) {
  const [t, locale] = await Promise.all([getParentT("view.rights"), getAppLocale()]);
  const sub = (base + 1) as 3 | 4;

  return (
    <ParentSection id="rights" icon={FolderLock} title={t("title")} base={base}>
      <p className="max-w-2xl leading-relaxed text-muted-foreground">{t("intro", { center: centerName })}</p>

      <div className="mt-5 grid gap-4 @xl:grid-cols-2">
        {DATA_REQUEST_TYPES.map((type) => {
          const open = requests.find((r) => r.type === type && r.status === "open");
          const Icon = type === "export" ? Download : Trash2;
          return (
            <div
              key={type}
              className={cn(
                "flex flex-col items-start gap-4 rounded-2xl border p-4",
                type === "delete" ? "border-destructive/20 bg-danger-soft/30" : "bg-background",
              )}
            >
              <div className="space-y-1">
                <Heading level={sub} className="flex items-center gap-2 font-semibold">
                  <Icon className={cn("size-5", type === "delete" ? "text-destructive" : "text-primary")} aria-hidden />
                  {type === "export" ? t("exportTitle") : t("deleteTitle")}
                </Heading>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {type === "export" ? t("exportText") : t("deleteText")}
                </p>
              </div>
              {open ? (
                <p className="mt-auto flex items-start gap-2 rounded-xl bg-secondary/80 px-3 py-2.5 text-sm font-medium">
                  <Hourglass className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  {t("openNote", { date: formatDate(open.createdAt, { locale, now }) })}
                </p>
              ) : (
                <DataRequestButton childId={childId} childName={childName} type={type} preview={preview} />
              )}
            </div>
          );
        })}
      </div>

      {requests.length > 0 && (
        <div className="mt-6 space-y-3">
          <Heading level={sub} className="font-semibold">
            {t("historyTitle")}
          </Heading>
          <ul className="divide-y rounded-2xl border">
            {requests.map((r) => (
              <li key={r.id} className="flex items-start gap-3 px-4 py-3">
                {r.status === "open" ? (
                  <Hourglass className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                ) : r.status === "done" ? (
                  <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
                ) : (
                  <CircleX className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <div className="min-w-0 space-y-0.5 text-[15px]">
                  <p className="font-medium">
                    {t(`type.${r.type}`)}
                    <span className="font-normal text-muted-foreground"> · {formatDate(r.createdAt, { locale, now })}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {r.status === "open"
                      ? t("status.open")
                      : t(`status.${r.status}`, { date: formatDate(r.resolvedAt ?? r.createdAt, { locale, now }) })}
                  </p>
                  {r.comment && r.status !== "open" && (
                    <p className="text-sm leading-relaxed">{t("answer", { comment: r.comment })}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ParentSection>
  );
}
