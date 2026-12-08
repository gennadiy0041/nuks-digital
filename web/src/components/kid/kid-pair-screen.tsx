"use client";

import { Delete } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { CoachImage } from "@/components/coach-image";
import { PAIR_CODE_LENGTH } from "@/lib/kid/rules";
import { cn } from "@/lib/utils";

type Status = "idle" | "checking" | "error" | "wait" | "offline";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
const LENGTH = PAIR_CODE_LENGTH;
const HALF = Math.ceil(LENGTH / 2);

/**
 * Подключение планшета ребёнка для взрослого: большая цифровая клавиатура (клавиши ≥ 72 px),
 * 8 цифр с экрана специалиста (две группы по 4, как на экране специалиста).
 * Ошибка — спокойным цветом и мягким покачиванием, без красного.
 */
export function KidPairScreen() {
  const t = useTranslations("kid.pair");
  const router = useRouter();
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [shake, setShake] = useState(0);
  const typed = useRef("");
  const busy = useRef(false);

  const submit = useCallback(
    async (value: string) => {
      busy.current = true;
      setStatus("checking");
      try {
        const res = await fetch("/api/kid/pair", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code: value }),
          cache: "no-store",
        });
        const body = (await res.json().catch(() => null)) as { ok?: boolean; token?: string } | null;
        if (res.ok && body?.ok && body.token) {
          router.replace(`/kid/${encodeURIComponent(body.token)}`);
          return;
        }
        typed.current = "";
        setCode("");
        setShake((n) => n + 1);
        setStatus(res.status === 429 ? "wait" : "error");
      } catch {
        typed.current = "";
        setCode("");
        setStatus("offline");
      } finally {
        busy.current = false;
      }
    },
    [router],
  );

  const press = useCallback(
    (d: string) => {
      if (busy.current || typed.current.length >= LENGTH) return;
      const next = typed.current + d;
      typed.current = next;
      setCode(next);
      setStatus((s) => (s === "wait" ? s : "idle"));
      if (next.length === LENGTH) void submit(next);
    },
    [submit],
  );

  const erase = useCallback(() => {
    if (busy.current) return;
    typed.current = typed.current.slice(0, -1);
    setCode(typed.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") erase();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, erase]);

  const message =
    status === "error"
      ? t("error")
      : status === "wait"
        ? t("wait")
        : status === "offline"
          ? t("offline")
          : status === "checking"
            ? t("connecting")
            : t("subtitle");

  return (
    <main data-testid="kid-pair" className="absolute inset-0 overflow-y-auto">
      <div className="flex min-h-full flex-col items-center justify-center gap-5 px-5 py-6 landscape:flex-row landscape:gap-[6vw]">
        <div className="flex flex-col items-center gap-3 text-center landscape:max-w-[420px]">
          <div className="kid-float w-[min(34vw,18vh,200px)] landscape:w-[min(22vw,34vh,260px)]" role="img" aria-label={t("coachLabel")}>
            <CoachImage coach="bear" priority alt="" sizes="(orientation: landscape) 22vw, 34vw" />
          </div>
          <h1 className="font-display text-[clamp(1.7rem,2vw+1.1rem,2.8rem)] leading-tight font-bold">{t("title")}</h1>
          <p
            role="status"
            aria-live="polite"
            className={cn(
              "min-h-14 max-w-[24rem] text-[clamp(1.05rem,0.5vw+0.95rem,1.35rem)] font-medium text-balance",
              status === "error" || status === "wait" || status === "offline" ? "text-[#3f5875]" : "text-kid-ink/75",
            )}
          >
            {message}
          </p>
        </div>

        <div className="flex flex-col items-center gap-5">
          <div
            key={shake}
            className={cn("flex gap-[5px] min-[420px]:gap-1.5 sm:gap-2 lg:gap-3", shake > 0 && "kid-shake")}
            role="img"
            aria-label={`${t("codeLabel")}: ${code.split("").join(" ") || "—"}`}
          >
            {Array.from({ length: LENGTH }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "grid h-14 w-[34px] place-items-center rounded-xl border-[3px] bg-[#fff6ea] font-display text-2xl font-bold min-[420px]:h-16 min-[420px]:w-10 sm:w-12 sm:rounded-2xl sm:text-3xl lg:h-[72px] lg:w-14",
                  i === HALF && "ml-[5px] min-[420px]:ml-1.5 sm:ml-2 lg:ml-3",
                  i < code.length ? "border-[#56708f] text-kid-ink" : "border-dashed border-[#d6ab88] text-transparent",
                  i === code.length && status !== "checking" && "border-solid border-[#a8533a]",
                )}
              >
                {code[i] ?? "·"}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {KEYS.map((d) => (
              <button
                key={d}
                type="button"
                data-testid={`kid-code-key-${d}`}
                aria-label={t("digit", { d })}
                onClick={() => press(d)}
                disabled={status === "checking"}
                className="kid-key size-[76px] text-[2rem] sm:size-[84px]"
              >
                {d}
              </button>
            ))}
            <span aria-hidden />
            <button
              type="button"
              data-testid="kid-code-key-0"
              aria-label={t("digit", { d: "0" })}
              onClick={() => press("0")}
              disabled={status === "checking"}
              className="kid-key size-[76px] text-[2rem] sm:size-[84px]"
            >
              0
            </button>
            <button
              type="button"
              data-testid="kid-code-erase"
              aria-label={t("erase")}
              onClick={erase}
              disabled={status === "checking" || code.length === 0}
              className="kid-key size-[76px] sm:size-[84px]"
            >
              <Delete className="size-8" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
