"use client";

import { Delete } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Status = "idle" | "checking" | "wrong" | "wait" | "offline" | "leaving";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

/**
 * Код взрослого для выхода (4 цифры, настройка специалиста). Неверный код — мягкое покачивание, без красного.
 * Если занятие уже недоступно (404), выход разрешается без кода: защищать больше нечего.
 * Модальное окно: фокус на «1» при открытии, Tab и Shift+Tab ходят по кругу внутри окна (остальной экран
 * в это время inert — см. kid-app.tsx), Esc и «Отмена» закрывают окно, фокус возвращает родитель (на замок).
 */
export function KidExitPad({ token, onCancel, onExit }: { token: string; onCancel: () => void; onExit: () => void }) {
  const t = useTranslations("kid.exit");
  const [digits, setDigits] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [shake, setShake] = useState(0);
  const busy = useRef(false);
  const typed = useRef("");
  const firstKey = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    firstKey.current?.focus();
  }, []);

  const check = useCallback(
    async (pin: string) => {
      busy.current = true;
      setStatus("checking");
      try {
        const res = await fetch(`/api/kid/${encodeURIComponent(token)}/exit`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ pin }),
          cache: "no-store",
        });
        if (res.ok || res.status === 404) {
          setStatus("leaving");
          onExit();
          return;
        }
        typed.current = "";
        setDigits("");
        setShake((n) => n + 1);
        setStatus(res.status === 429 ? "wait" : "wrong");
      } catch {
        typed.current = "";
        setDigits("");
        setStatus("offline");
      } finally {
        busy.current = false;
      }
    },
    [token, onExit],
  );

  const press = useCallback(
    (d: string) => {
      if (busy.current || typed.current.length >= 4) return;
      const next = typed.current + d;
      typed.current = next;
      setDigits(next);
      setStatus((s) => (s === "wait" ? s : "idle"));
      if (next.length === 4) void check(next);
    },
    [check],
  );

  const erase = useCallback(() => {
    if (busy.current) return;
    typed.current = typed.current.slice(0, -1);
    setDigits(typed.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        // Ловушка фокуса: по кругу внутри окна.
        const keys = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
        const first = keys[0];
        const last = keys[keys.length - 1];
        if (!first || !last) return;
        const active = document.activeElement;
        const inside = !!active && !!dialog.current?.contains(active);
        if (!inside || (e.shiftKey && active === first) || (!e.shiftKey && active === last)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
        return;
      }
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") erase();
      else if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, erase, onCancel]);

  const message =
    status === "wrong" ? t("wrong") : status === "wait" ? t("wait") : status === "offline" ? t("offline") : status === "leaving" ? t("leaving") : t("hint");

  return (
    <div
      className="kid-fade fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#2b1b12]/55 p-4"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kid-exit-title"
        data-testid="kid-exit"
        className="kid-card kid-pop relative w-full max-w-[360px] px-6 pt-6 pb-5"
      >
        <h2 id="kid-exit-title" className="text-center font-display text-2xl font-bold">
          {t("title")}
        </h2>
        <div key={shake} className={cn("mt-4 flex justify-center gap-4", shake > 0 && "kid-shake")} aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={cn(
                "size-5 rounded-full border-[3px] border-[#56708f] transition-colors",
                i < digits.length ? "bg-[#56708f]" : "bg-transparent",
              )}
            />
          ))}
        </div>
        <p role="status" aria-live="polite" className="mt-3 min-h-6 text-center text-lg font-medium text-[#3f5875]">
          {message}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-3">
          {KEYS.map((d, i) => (
            <button
              key={d}
              ref={i === 0 ? firstKey : undefined}
              type="button"
              data-testid={`kid-pin-key-${d}`}
              aria-label={t("digit", { d })}
              className="kid-key h-[72px] text-3xl"
              onClick={() => press(d)}
            >
              {d}
            </button>
          ))}
          <button type="button" data-testid="kid-pin-cancel" className="kid-key h-[72px] text-base font-semibold" onClick={onCancel}>
            {t("cancel")}
          </button>
          <button
            type="button"
            data-testid="kid-pin-key-0"
            aria-label={t("digit", { d: "0" })}
            className="kid-key h-[72px] text-3xl"
            onClick={() => press("0")}
          >
            0
          </button>
          <button type="button" aria-label={t("erase")} className="kid-key h-[72px]" onClick={erase}>
            <Delete className="size-7" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
