"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardCheck, FileText, HeartHandshake, LineChart, Sparkles, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** Вкладки страниц ребёнка: Профиль, Оценка, AI-план, Динамика, Отчёт, Семья (навигация ссылками, не ARIA-tabs). */
export function ChildTabs({ childId }: { childId: string }) {
  const pathname = usePathname();
  const t = useTranslations("cabinet");
  const navRef = useRef<HTMLElement>(null);

  // На телефоне вкладки прокручиваются: держим активную в поле зрения.
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !el || nav.scrollWidth <= nav.clientWidth) return;
    const navRect = nav.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    nav.scrollBy({ left: elRect.left - navRect.left - (navRect.width - elRect.width) / 2 });
  }, [pathname]);
  const base = `/app/children/${childId}`;
  const tabs = [
    { key: "profile", href: base, icon: UserRound, active: pathname === base || pathname.startsWith(`${base}/edit`) },
    { key: "assessment", href: `${base}/assessment`, icon: ClipboardCheck },
    { key: "plan", href: `${base}/plan`, icon: Sparkles },
    { key: "dynamics", href: `${base}/dynamics`, icon: LineChart },
    { key: "report", href: `${base}/report`, icon: FileText },
    { key: "family", href: `${base}/family`, icon: HeartHandshake },
  ].map((tab) => ({ ...tab, active: tab.active ?? (pathname === tab.href || pathname.startsWith(`${tab.href}/`)) }));

  return (
    <nav ref={navRef} aria-label={t("childTabs.label")} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b">
        {tabs.map(({ key, href, icon: Icon, active }) => (
          <li key={key}>
            <Link
              href={href}
              data-tour={`child-tab-${key}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative inline-flex min-h-12 items-center gap-2 rounded-t-xl px-3.5 text-[15px] font-medium transition-colors sm:px-4",
                active
                  ? "text-foreground after:absolute after:inset-x-2 after:-bottom-px after:h-[3px] after:rounded-full after:bg-primary"
                  : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
              )}
            >
              <Icon className={cn("size-[18px] shrink-0", active ? "text-primary" : "")} aria-hidden />
              {t(`childTabs.${key}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
