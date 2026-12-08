"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, BadgeCheck, House, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const ITEMS = [
  { key: "team", href: "/app/team", icon: Users, exact: true },
  { key: "transfer", href: "/app/team/transfer", icon: ArrowLeftRight, exact: false },
  { key: "exercises", href: "/app/team/exercises", icon: House, exact: false },
  { key: "tariff", href: "/app/team/tariff", icon: BadgeCheck, exact: false },
] as const;

/** Вкладки раздела руководителя (навигация ссылками, как вкладки ребёнка; на телефоне прокручиваются). */
export function TeamTabs() {
  const pathname = usePathname();
  const t = useTranslations("team.nav");
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !el || nav.scrollWidth <= nav.clientWidth) return;
    const navRect = nav.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    nav.scrollBy({ left: elRect.left - navRect.left - (navRect.width - elRect.width) / 2 });
  }, [pathname]);

  return (
    <nav ref={navRef} aria-label={t("label")} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b">
        {ITEMS.map(({ key, href, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={key}>
              <Link
                href={href}
                data-testid={`team-tab-${key}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex min-h-12 items-center gap-2 rounded-t-xl px-3.5 text-[15px] font-medium transition-colors sm:px-4",
                  active
                    ? "text-foreground after:absolute after:inset-x-2 after:-bottom-px after:h-[3px] after:rounded-full after:bg-primary"
                    : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
                )}
              >
                <Icon className={cn("size-[18px] shrink-0", active && "text-primary")} aria-hidden />
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
