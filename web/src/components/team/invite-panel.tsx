"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Check, Copy, Link2, Loader2, Plus, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { createStaffInviteAction } from "@/app/app/team/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type InviteRole = "member" | "admin";

const noop = () => () => {};
const getOrigin = () => window.location.origin;
const canShareNow = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

const dateFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Almaty", day: "numeric", month: "long" });

interface CreatedInvite {
  link: string;
  role: InviteRole;
  title: string;
  expiresAt: string;
}

/**
 * «Пригласить специалиста»: роль + должность → одноразовая ссылка на 7 дней (QR, копирование, «Поделиться» на телефоне).
 * Ссылку показываем один раз: в базе только её отпечаток.
 */
export function InvitePanel({ orgName, isDemo }: { orgName: string; isDemo: boolean }) {
  const t = useTranslations("team");
  const origin = useSyncExternalStore(noop, getOrigin, () => "");
  const canShare = useSyncExternalStore(noop, canShareNow, () => false);
  const [role, setRole] = useState<InviteRole>("member");
  const [title, setTitle] = useState("");
  const [created, setCreated] = useState<CreatedInvite | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const linkRef = useRef<HTMLInputElement>(null);
  const positions = t.raw("invite.positions") as string[];

  // Новая ссылка: фокус на поле со ссылкой — скринридер прочитает её, а на телефоне её легко скопировать.
  useEffect(() => {
    if (created) linkRef.current?.focus();
  }, [created]);

  function create(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createStaffInviteAction({ role, title });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setCopied(false);
      setCreated({ link: `${origin}/invite/staff/${res.token}`, role, title: title.trim(), expiresAt: res.expiresAt });
    });
  }

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.link);
      setCopied(true);
      toast.success(t("invite.copied"));
    } catch {
      linkRef.current?.select();
      toast.error(t("invite.copyFailed"));
    }
  }

  async function share() {
    if (!created) return;
    try {
      await navigator.share({ title: t("invite.shareText", { org: orgName }), url: created.link });
    } catch {
      // Пользователь закрыл окно «Поделиться» — ничего не делаем.
    }
  }

  function reset() {
    setCreated(null);
    setTitle("");
    setRole("member");
  }

  if (created) {
    return (
      <div className="space-y-4" data-testid="team-invite-result">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-success-soft text-success" aria-hidden>
            <Check className="size-5" />
          </span>
          <div className="min-w-0">
            <p role="status" className="font-semibold">
              {t("invite.ready")}
            </p>
            <p className="text-sm text-muted-foreground">
              {created.title
                ? t("invite.readyFor", { role: t(`roleTitles.${created.role}`), position: created.title })
                : t(`roleTitles.${created.role}`)}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="team-invite-link" className="text-sm font-semibold">
            {t("invite.link")}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              ref={linkRef}
              id="team-invite-link"
              data-testid="team-invite-link"
              readOnly
              value={created.link}
              onFocus={(e) => e.currentTarget.select()}
              className="h-12 min-w-0 flex-1 rounded-xl border border-input bg-secondary/40 px-3.5 font-mono text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35"
            />
            <div className="flex gap-2">
              <Button type="button" className="h-12 flex-1 rounded-xl px-4 sm:flex-none" onClick={copy} data-testid="team-invite-copy">
                {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                {t("invite.copy")}
              </Button>
              {canShare && (
                <Button type="button" variant="outline" className="h-12 flex-1 rounded-xl px-4 sm:flex-none" onClick={share}>
                  <Share2 className="size-4" aria-hidden />
                  {t("invite.share")}
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-4 rounded-2xl border bg-background p-4 sm:flex-row sm:items-center">
          <div className="shrink-0 rounded-xl border bg-white p-2.5">
            <QRCodeSVG value={created.link} size={152} level="M" marginSize={1} fgColor="#2b1b12" title={t("invite.qrTitle")} />
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-medium">{t("invite.qrHint")}</p>
            <p className="text-muted-foreground">{t("invite.expires", { date: dateFmt.format(new Date(created.expiresAt)) })}</p>
            <p className="font-medium text-warning">{t("invite.onceNote")}</p>
            {isDemo && <p className="text-muted-foreground">{t("invite.demoNote")}</p>}
          </div>
        </div>

        <Button type="button" variant="outline" className="h-11 rounded-xl px-4" onClick={reset}>
          <Plus className="size-4" aria-hidden />
          {t("invite.another")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={create} className="space-y-5" noValidate>
      <fieldset>
        <legend className="mb-2 text-[15px] font-semibold">{t("invite.role")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["member", "admin"] as const).map((r) => (
            <label
              key={r}
              className={cn(
                "flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border-2 border-border bg-card p-3.5 transition-colors hover:border-[#d9b99c]",
                "has-[:checked]:border-primary has-[:checked]:bg-peach-soft has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
              )}
            >
              <input
                type="radio"
                name="invite-role"
                value={r}
                checked={role === r}
                onChange={() => setRole(r)}
                className="mt-0.5 size-5 shrink-0 accent-[#a8533a]"
              />
              <span className="min-w-0">
                <span className="block font-semibold leading-tight">{t(`roleTitles.${r}`)}</span>
                <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{t(`roleHints.${r}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <label htmlFor="team-invite-title" className="block text-[15px] font-semibold">
          {t("invite.position")}
          <span className="font-normal text-muted-foreground"> · {t("common.optional")}</span>
        </label>
        <input
          id="team-invite-title"
          name="title"
          list="team-invite-positions"
          maxLength={80}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-describedby="team-invite-title-hint"
          className="block h-12 w-full rounded-xl border border-input bg-card px-4 text-base outline-none placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 sm:max-w-sm"
        />
        <datalist id="team-invite-positions">
          {positions.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <p id="team-invite-title-hint" className="text-sm text-muted-foreground">
          {t("invite.positionHint")}
        </p>
      </div>

      <Button type="submit" className="h-12 rounded-xl px-5 text-[15px]" disabled={pending || !origin} data-testid="team-invite-create">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
        {pending ? t("invite.creating") : t("invite.create")}
      </Button>
    </form>
  );
}
