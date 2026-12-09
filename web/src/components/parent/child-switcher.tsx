"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { CoachImage } from "@/components/coach-image";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { COACHES, isCoachKey } from "@/lib/coaches";

/** Выбор ребёнка в шапке кабинета родителя (если законный представитель у нескольких детей). */
export function ChildSwitcher({ items }: { items: { id: string; name: string; coach: string }[] }) {
  const t = useTranslations("parent.shell");
  const pathname = usePathname();
  const current = items.find((c) => pathname === `/parent/children/${c.id}` || pathname.startsWith(`/parent/children/${c.id}/`));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-11 max-w-[8.5rem] items-center gap-2 rounded-xl border bg-card px-3 text-[15px] font-medium shadow-xs transition-colors hover:bg-secondary min-[420px]:max-w-[11rem] sm:max-w-[16rem]"
          aria-label={current ? t("switchCurrent", { name: current.name }) : t("switchLabel")}
        >
          <span className="truncate">{current ? current.name : t("switchLabel")}</span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56 rounded-xl p-1.5">
        <DropdownMenuLabel className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t("switchLabel")}
        </DropdownMenuLabel>
        {items.map((c) => {
          const coach = isCoachKey(c.coach) ? c.coach : "bear";
          const active = c.id === current?.id;
          return (
            <DropdownMenuItem key={c.id} asChild className="min-h-11 rounded-lg text-[15px]">
              <Link href={`/parent/children/${c.id}`} aria-current={active ? "page" : undefined}>
                <span className="size-8 shrink-0 overflow-hidden rounded-full" style={{ backgroundColor: COACHES[coach].soft }}>
                  <CoachImage coach={coach} variant="avatar" sizes="32px" alt="" />
                </span>
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {active && <Check className="size-4 text-primary" aria-hidden />}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
