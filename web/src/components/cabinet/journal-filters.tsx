"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { ACTION_GROUPS } from "@/components/cabinet/audit-format";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "all";

/** Фильтры журнала: ребёнок и группа действий. Состояние — в адресе (?child=&group=), страница сбрасывается. */
export function JournalFilters({
  options,
  childId,
  group,
}: {
  options: { id: string; displayName: string }[];
  childId: string | null;
  group: string | null;
}) {
  const t = useTranslations("cabinet");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function apply(next: { child?: string | null; group?: string | null }) {
    const params = new URLSearchParams();
    const c = next.child !== undefined ? next.child : childId;
    const g = next.group !== undefined ? next.group : group;
    if (c) params.set("child", c);
    if (g) params.set("group", g);
    const qs = params.toString();
    startTransition(() => router.push(qs ? `/app/journal?${qs}` : "/app/journal"));
  }

  return (
    <div className="flex flex-wrap items-end gap-3" aria-busy={pending}>
      <div className="w-full space-y-1.5 sm:w-56">
        <Label htmlFor="journal-child">{t("journal.filterChild")}</Label>
        <Select value={childId ?? ALL} onValueChange={(v) => apply({ child: v === ALL ? null : v })}>
          <SelectTrigger id="journal-child" className="h-11 w-full rounded-xl bg-card data-[size=default]:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL} className="min-h-10">
              {t("journal.allChildren")}
            </SelectItem>
            {options.map((c) => (
              <SelectItem key={c.id} value={c.id} className="min-h-10">
                {c.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="w-full space-y-1.5 sm:w-56">
        <Label htmlFor="journal-group">{t("journal.filterGroup")}</Label>
        <Select value={group ?? ALL} onValueChange={(v) => apply({ group: v === ALL ? null : v })}>
          <SelectTrigger id="journal-group" className="h-11 w-full rounded-xl bg-card data-[size=default]:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL} className="min-h-10">
              {t("audit.groups.all")}
            </SelectItem>
            {ACTION_GROUPS.map((g) => (
              <SelectItem key={g.key} value={g.key} className="min-h-10">
                {t(`audit.groups.${g.key}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {(childId || group) && (
        <Button type="button" variant="ghost" className="h-11 rounded-xl" onClick={() => apply({ child: null, group: null })}>
          <X className="size-4" aria-hidden />
          {t("journal.reset")}
        </Button>
      )}
      {pending && <Loader2 className="mb-3 size-5 animate-spin text-muted-foreground" aria-hidden />}
    </div>
  );
}
