"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, Globe } from "lucide-react";
import { setLocale } from "@/i18n/actions";
import { DEFAULT_LOCALE, LOCALES, isLocale, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

/**
 * Названия языков — на самих языках и не переводятся (их должен узнать тот, кто не читает текущий язык интерфейса).
 * short — в закрытом списке («Рус · Қаз · Eng»), full — имя пункта для скринридера.
 */
const LANGUAGES: Record<Locale, { short: string; full: string }> = {
  ru: { short: "Рус", full: "Русский" },
  kk: { short: "Қаз", full: "Қазақша" },
  en: { short: "Eng", full: "English" },
};

/** Подпись поля на всех трёх языках — по той же причине. */
const FIELD_LABEL = "Язык · Тіл · Language";

function useCurrentLocale(): Locale {
  const locale = useLocale();
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
}

/**
 * Пометка «перевод черновой» (common.i18nNote) для kk/en. В ru ключа нет — тогда ничего не выводим.
 * Показывайте её один раз на странице: рядом с одним из переключателей.
 */
export function LocaleNote({ className }: { className?: string }) {
  const locale = useCurrentLocale();
  const t = useTranslations("common");
  if (locale === DEFAULT_LOCALE || !t.has("i18nNote")) return null;
  return (
    <p lang={locale} className={cn("text-xs leading-snug text-muted-foreground", className)}>
      {t("i18nNote")}
    </p>
  );
}

/**
 * Переключатель языка интерфейса: нативный select (клавиатура, скринридер и системный выбор на телефоне работают сами).
 * Язык хранится в cookie NEXT_LOCALE (Server Action setLocale), затем router.refresh() перерисовывает страницу —
 * введённое в формы и состояние клиентских компонентов сохраняются. note — показать под ним пометку о черновом переводе;
 * compact — без значка глобуса (шапки, где каждый пиксель на счету: лендинг на 1280 px, телефон).
 */
export function LocaleSwitcher({
  className,
  note = false,
  compact = false,
}: {
  className?: string;
  note?: boolean;
  compact?: boolean;
}) {
  const locale = useCurrentLocale();
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  // Выбранное значение видно сразу, пока сервер отвечает; после обновления страницы — снова язык запроса.
  const [selected, setSelected] = useState<Locale>(locale);
  const [shown, setShown] = useState<Locale>(locale);
  if (shown !== locale) {
    setShown(locale);
    setSelected(locale);
  }

  function change(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value;
    if (!isLocale(next) || next === selected) return;
    setSelected(next);
    startTransition(async () => {
      // Без связи (страница /offline, экран ребёнка из кэша) Server Action не дойдёт до сервера:
      // возвращаем прежний язык, а не роняем страницу в границу ошибки.
      const ok = await setLocale(next).then(
        (res) => res.ok,
        () => false,
      );
      if (ok) router.refresh();
      else setSelected(locale);
    });
  }

  return (
    <div className={cn("flex flex-col items-start gap-1.5", className)}>
      <label htmlFor={id} className="sr-only">
        {FIELD_LABEL}
      </label>
      <div className="relative inline-flex">
        {!compact && (
          <Globe
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground/65"
          />
        )}
        <select
          id={id}
          value={selected}
          onChange={change}
          aria-busy={pending || undefined}
          data-testid="locale-switcher"
          className={cn(
            "h-11 cursor-pointer appearance-none rounded-xl border border-border bg-card py-0 pr-8 font-semibold text-foreground/85 transition-colors hover:bg-secondary hover:text-foreground",
            compact ? "pl-3 text-sm" : "pl-9 text-[15px]",
            pending && "cursor-progress opacity-70",
          )}
        >
          {LOCALES.map((l) => (
            <option key={l} value={l} lang={l} aria-label={LANGUAGES[l].full}>
              {LANGUAGES[l].short}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-foreground/65"
        />
      </div>
      {note && <LocaleNote className="max-w-xs" />}
    </div>
  );
}
