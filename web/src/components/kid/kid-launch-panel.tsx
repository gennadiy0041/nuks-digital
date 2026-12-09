"use client";

import { CheckCircle2, Eye, EyeOff, Loader2, Lock, MonitorSmartphone, RefreshCw, Tablet, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/lib/format";
import {
  issueKidAccessAction,
  kidAccessStatusAction,
  type KidAccessStatusView,
  type KidAccessView,
  type KidActionError,
} from "./actions";

const noop = () => () => {};
const getOrigin = () => window.location.origin;
/** Код выхода, который стоит, пока специалист не задал свой (lib/dal/settings.ts, schema.prisma). */
const DEFAULT_EXIT_PIN = "1234";

/** «48291375» → «4829 1375» */
function formatCode(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

/**
 * Панель «Экран для ребёнка» на экране проведения занятия:
 *  - «Открыть на этом устройстве» → /kid/<token>?return=/app/lessons/<id> в этой же вкладке;
 *  - «Подключить планшет ребёнка» → QR-код ссылки и крупный 8-значный код (15 минут), живой статус подключения;
 *    каждое новое подключение отключает устройства, подключённые к занятию раньше (новый токен);
 *  - подсказка про выход и код выхода (показать/скрыть).
 */
export function KidLaunchPanel({ lessonId }: { lessonId: string }) {
  const t = useTranslations("kid.launch");
  const locale = useLocale();
  const router = useRouter();
  const origin = useSyncExternalStore(noop, getOrigin, () => "");
  const [status, setStatus] = useState<KidAccessStatusView | null>(null);
  const [pairing, setPairing] = useState<KidAccessView | null>(null);
  const [busy, setBusy] = useState<"open" | "pair" | null>(null);
  const [error, setError] = useState<KidActionError | "network" | null>(null);
  const [showPin, setShowPin] = useState(false);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    kidAccessStatusAction({ lessonId })
      .then((r) => {
        if (alive && r.ok) setStatus(r.status);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lessonId]);

  const waiting = !!pairing && !pairing.pairedAt;

  // Пока открыт QR-код: живой статус подключения и обратный отсчёт срока кода.
  useEffect(() => {
    if (!waiting) return;
    let alive = true;
    const poll = window.setInterval(() => {
      kidAccessStatusAction({ lessonId })
        .then((r) => {
          if (!alive || !r.ok) return;
          setStatus(r.status);
          if (r.status.pairedAt) setPairing((p) => (p ? { ...p, pairedAt: r.status.pairedAt } : p));
        })
        .catch(() => {});
    }, 2500);
    const tick = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => {
      alive = false;
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [waiting, lessonId]);

  const errorText = (e: KidActionError | "network") =>
    e === "closed" ? t("closed") : e === "stopped" ? t("stopped") : t("error");

  const openHere = async () => {
    setBusy("open");
    setError(null);
    try {
      const r = await issueKidAccessAction({ lessonId, mode: "this-device" });
      if (!r.ok) {
        setError(r.error);
        setBusy(null);
        return;
      }
      router.push(`/kid/${encodeURIComponent(r.access.token)}?return=${encodeURIComponent(`/app/lessons/${lessonId}`)}`);
    } catch {
      setError("network");
      setBusy(null);
    }
  };

  const pairTablet = async () => {
    setBusy("pair");
    setError(null);
    try {
      const r = await issueKidAccessAction({ lessonId, mode: "tablet" });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setNow(Date.now());
      setPairing(r.access);
    } catch {
      setError("network");
    } finally {
      setBusy(null);
    }
  };

  const unavailable = status !== null && !status.available;
  const expiresAt = pairing?.expiresAt ? new Date(pairing.expiresAt).getTime() : null;
  const minutesLeft = expiresAt !== null && now !== null ? Math.max(0, Math.ceil((expiresAt - now) / 60_000)) : null;
  const expired = minutesLeft === 0;
  const pairedAt = pairing?.pairedAt ?? (pairing ? null : status?.pairedAt) ?? null;
  const host = origin.replace(/^https?:\/\//, "");

  return (
    <section data-tour="kid-launch-panel" aria-label={t("title")} className="text-sm">
      <p className="text-muted-foreground">{t("description")}</p>

      {unavailable ? (
        <p className="mt-4 rounded-xl bg-secondary/70 p-3 text-sm font-medium">
          {status?.lessonStatus === "completed" || status?.lessonStatus === "cancelled" ? t("closed") : t("stopped")}
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-col gap-2">
            <Button
              type="button"
              data-testid="kid-launch-open"
              onClick={openHere}
              disabled={busy !== null}
              className="h-12 w-full rounded-xl text-[15px]"
            >
              {busy === "open" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <MonitorSmartphone className="size-4" aria-hidden />}
              {busy === "open" ? t("opening") : t("openHere")}
            </Button>
            <Button
              type="button"
              variant="outline"
              data-testid="kid-launch-pair"
              onClick={pairTablet}
              disabled={busy !== null}
              className="h-12 w-full rounded-xl text-[15px]"
            >
              {busy === "pair" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Tablet className="size-4" aria-hidden />}
              {t("pairTablet")}
            </Button>
          </div>

          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-sm font-medium text-warning">
              {errorText(error)}
            </p>
          )}

          {pairing && (
            <div className="mt-4 rounded-xl border bg-background p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{t("pairTitle")}</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="-mt-1 -mr-1 size-11 rounded-xl"
                  onClick={() => setPairing(null)}
                  aria-label={t("hide")}
                >
                  <X className="size-5" aria-hidden />
                </Button>
              </div>
              {pairing.pairedAt ? (
                <div className="mt-3 flex flex-col items-center gap-3 text-center">
                  <span className="grid size-14 place-items-center rounded-full bg-success-soft text-success">
                    <CheckCircle2 className="size-8" aria-hidden />
                  </span>
                  <p data-testid="kid-launch-status" role="status" aria-live="polite" className="text-base font-semibold text-success">
                    {t("paired")}
                  </p>
                  <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={pairTablet} disabled={busy !== null}>
                    <RefreshCw className="size-4" aria-hidden />
                    {t("newCode")}
                  </Button>
                </div>
              ) : (
                <div className="mt-3 flex flex-col items-center gap-3 text-center">
                  <div className="rounded-xl border bg-white p-2.5">
                    <QRCodeSVG
                      value={`${origin}/kid/${pairing.token}`}
                      size={176}
                      level="M"
                      marginSize={1}
                      fgColor="#2b1b12"
                      title={t("qrTitle")}
                    />
                  </div>
                  <p className="font-medium">{t("scan")}</p>
                  <p className="text-muted-foreground">{t("orCode", { url: `${host}/kid` })}</p>
                  {pairing.code && !expired ? (
                    <div>
                      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("codeLabel")}</p>
                      <p
                        data-testid="kid-launch-code"
                        className="font-display text-[2.3rem] leading-tight font-bold tracking-[0.06em] whitespace-nowrap tabular-nums"
                      >
                        {formatCode(pairing.code)}
                      </p>
                      {minutesLeft !== null && <p className="text-muted-foreground">{t("expiresIn", { min: minutesLeft })}</p>}
                    </div>
                  ) : (
                    <>
                      <p className="font-medium text-warning">{t("expired")}</p>
                      <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={pairTablet} disabled={busy !== null}>
                        <RefreshCw className="size-4" aria-hidden />
                        {t("newCode")}
                      </Button>
                    </>
                  )}
                  <p
                    data-testid="kid-launch-status"
                    role="status"
                    aria-live="polite"
                    className="flex items-center gap-2 font-semibold text-muted-foreground"
                  >
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                    {t("waiting")}
                  </p>
                  {pairing.revokedPrevious && <p className="text-xs text-muted-foreground">{t("revoked")}</p>}
                </div>
              )}
            </div>
          )}

          {!pairing && pairedAt && (
            <p className="mt-3 flex items-center gap-2 text-sm font-medium text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              {t("pairedAt", { time: formatTime(pairedAt, locale) })}
            </p>
          )}
        </>
      )}

      <div className="mt-4 rounded-xl bg-secondary/60 p-3 text-sm">
        <p className="flex items-center gap-2 font-semibold">
          <Lock className="size-4" aria-hidden />
          {t("exitTitle")}
        </p>
        <p className="mt-1 text-muted-foreground">
          {t("exitHint")}{" "}
          <Link href="/app/settings" className="font-medium text-foreground underline underline-offset-2">
            {t("settings")}
          </Link>
          .
        </p>
        {status?.exitPin === DEFAULT_EXIT_PIN && (
          <p data-testid="kid-launch-default-pin" className="mt-1 font-medium text-warning">
            {t("defaultPin")}
          </p>
        )}
        {status && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="font-medium tabular-nums">{showPin ? t("pinShown", { pin: status.exitPin }) : t("pinHidden")}</span>
            <Button
              type="button"
              variant="ghost"
              className="h-11 rounded-xl px-3"
              aria-pressed={showPin}
              onClick={() => setShowPin((v) => !v)}
            >
              {showPin ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              {showPin ? t("hidePin") : t("showPin")}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
