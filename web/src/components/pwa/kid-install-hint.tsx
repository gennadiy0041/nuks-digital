"use client";

import { CheckCircle2, Download, Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  canPromptInstall,
  devicePlatform,
  isInstalledApp,
  promptInstall,
  subscribeInstall,
  type DevicePlatform,
} from "@/lib/offline/install";

const STEPS: Record<DevicePlatform, readonly string[]> = {
  ios: ["ios1", "ios2", "ios3"],
  android: ["android1", "android2", "android3"],
  desktop: ["desktop1"],
};
const ORDER: readonly DevicePlatform[] = ["ios", "android", "desktop"];

/**
 * Подсказка для взрослого на экране подключения планшета (/kid): как поставить экран занятия на главный экран,
 * закрепить его (Гид-доступ, закрепление экрана) и что будет без интернета. Ребёнок её не видит: на экране
 * занятия (/kid/<токен>) подсказки нет. Подробная версия для центра — docs/DEVICE_SETUP.md.
 */
export function KidInstallHint() {
  const t = useTranslations("pwa.install");
  const installed = useSyncExternalStore(subscribeInstall, isInstalledApp, () => false);
  const canPrompt = useSyncExternalStore(subscribeInstall, canPromptInstall, () => false);
  const [platform, setPlatform] = useState<DevicePlatform>("desktop");
  const bold = (chunks: React.ReactNode) => <strong className="font-semibold text-foreground">{chunks}</strong>;

  const steps = (p: DevicePlatform) => (
    <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-snug marker:font-semibold marker:text-muted-foreground">
      {STEPS[p].map((key) => (
        <li key={key}>{t.rich(key, { b: bold })}</li>
      ))}
    </ol>
  );

  return (
    <Dialog onOpenChange={(open) => open && setPlatform(devicePlatform())}>
      <DialogTrigger asChild>
        <button
          type="button"
          data-testid="kid-install-hint"
          title={installed ? t("buttonInstalled") : t("button")}
          className="absolute top-[max(env(safe-area-inset-top),12px)] right-[max(env(safe-area-inset-right),12px)] z-20 inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-[#d6ab88]/70 bg-[#fff6ea]/90 px-3.5 text-sm font-semibold text-[#3f5875] shadow-sm backdrop-blur-sm transition-colors hover:bg-[#fff6ea] max-[559px]:px-0 [@media(max-height:560px)]:px-0"
        >
          {installed ? <Settings2 className="size-5" aria-hidden /> : <Download className="size-5" aria-hidden />}
          {/* На телефоне и в альбомной ориентации телефона — только значок: подпись налезала бы на медвежонка. */}
          <span className="max-[559px]:sr-only [@media(max-height:560px)]:sr-only">
            {installed ? t("buttonInstalled") : t("button")}
          </span>
        </button>
      </DialogTrigger>
      <DialogContent
        data-testid="kid-install-dialog"
        className="max-h-[min(88dvh,46rem)] overflow-y-auto rounded-2xl sm:max-w-lg"
        // Клавиатура экрана подключения слушает цифры на всей странице — пока открыта подсказка, она молчит
        // (во время анимации закрытия — уже нет: цифры, набранные сразу после «Понятно», не теряются).
        onKeyDown={(e) => {
          if (e.currentTarget.dataset.state !== "open") return;
          if (/^\d$/.test(e.key) || e.key === "Backspace") e.stopPropagation();
        }}
      >
        <DialogHeader>
          <DialogTitle className="font-display text-lg">{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        <section className="space-y-3" aria-labelledby="kid-install-section">
          <h3 id="kid-install-section" className="font-semibold">
            {t("installSection")}
          </h3>
          {installed ? (
            <p className="flex items-start gap-2 rounded-xl bg-success-soft p-3 text-sm">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              {t("installed")}
            </p>
          ) : (
            <>
              <p className="text-sm leading-snug text-muted-foreground">{t("installLead")}</p>
              {canPrompt && (
                <Button
                  data-testid="kid-install-now"
                  className="h-11 rounded-xl px-5"
                  onClick={() => void promptInstall()}
                >
                  <Download aria-hidden />
                  {t("installNow")}
                </Button>
              )}
              <div className="space-y-2 rounded-xl bg-secondary/60 p-3">
                <p className="text-sm font-semibold">{t(platform)}</p>
                {steps(platform)}
              </div>
              <details className="group rounded-xl border px-3 py-1">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                  {t("otherDevices")}
                </summary>
                <div className="space-y-3 pb-3">
                  {ORDER.filter((p) => p !== platform).map((p) => (
                    <div key={p} className="space-y-1.5">
                      <p className="text-sm font-semibold">{t(p)}</p>
                      {steps(p)}
                    </div>
                  ))}
                </div>
              </details>
            </>
          )}
        </section>

        <section className="space-y-2" aria-labelledby="kid-lock-section">
          <h3 id="kid-lock-section" className="font-semibold">
            {t("lockSection")}
          </h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-snug">
            <li>{t.rich("lockIos", { b: bold })}</li>
            <li>{t.rich("lockAndroid", { b: bold })}</li>
            <li>{t("lockApp")}</li>
          </ul>
        </section>

        <section className="space-y-2" aria-labelledby="kid-prep-section">
          <h3 id="kid-prep-section" className="font-semibold">
            {t("prepSection")}
          </h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-snug">
            <li>{t("prepLock")}</li>
            <li>{t("prepSound")}</li>
            <li>{t("prepPower")}</li>
          </ul>
        </section>

        <section className="space-y-2" aria-labelledby="kid-offline-section">
          <h3 id="kid-offline-section" className="font-semibold">
            {t("offlineSection")}
          </h3>
          <p className="text-sm leading-snug">{t("offlineText")}</p>
          <p className="text-sm leading-snug text-muted-foreground">{t("offlineCheck")}</p>
        </section>

        <DialogFooter>
          <DialogClose asChild>
            <Button className="h-11 rounded-xl px-6">{t("close")}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
