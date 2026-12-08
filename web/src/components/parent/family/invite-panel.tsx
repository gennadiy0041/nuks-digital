"use client";

import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Check, Copy, Link2, Loader2, Send, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { createParentInviteAction } from "@/app/app/children/[id]/family/actions";
import { relationKey } from "@/components/parent/relation";
import { Button } from "@/components/ui/button";
import { GUARDIAN_RELATIONS } from "@/lib/consent";
import { cn } from "@/lib/utils";

const noop = () => () => {};
const getCanShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

/**
 * «Пригласить родителя»: выбор, кого приглашаем → ссылка (показывается один раз), «Копировать», «Поделиться» (на телефоне)
 * и QR-код. Письма и сообщения система не отправляет — ссылку передаёт сам специалист.
 */
export function InvitePanel({ childId }: { childId: string }) {
  const t = useTranslations("parent.family.access");
  const tr = useTranslations("parent.common.relations");
  const tc = useTranslations("parent.common");
  const canShare = useSyncExternalStore(noop, getCanShare, () => false);
  const [relation, setRelation] = useState<string>(GUARDIAN_RELATIONS[0]);
  const [invite, setInvite] = useState<{ url: string; relation: string; expiresText: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const linkRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  function create() {
    startTransition(async () => {
      try {
        const res = await createParentInviteAction(childId, relation);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setCopied(false);
        setInvite({ url: `${window.location.origin}/invite/parent/${res.token}`, relation, expiresText: res.expiresText });
        requestAnimationFrame(() => resultRef.current?.focus());
      } catch {
        toast.error(tc("networkError"));
      }
    });
  }

  async function copy() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopied(true);
      toast.success(t("copied"));
    } catch {
      linkRef.current?.select();
      toast.error(t("copyFailed"));
    }
  }

  async function share() {
    if (!invite) return;
    try {
      await navigator.share({ title: t("shareTitle"), text: t("shareText"), url: invite.url });
    } catch {
      // Пользователь закрыл окно «Поделиться» — ничего не делаем.
    }
  }

  if (invite) {
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        aria-labelledby="invite-result-title"
        className="space-y-4 rounded-2xl border-2 border-primary/30 bg-peach-soft/60 p-4 outline-none sm:p-5"
      >
        <h4 id="invite-result-title" className="flex items-center gap-2 font-semibold">
          <Link2 className="size-5 text-primary" aria-hidden />
          {t("linkTitle", { relation: tr(relationKey(invite.relation)) })}
        </h4>
        <div className="space-y-3">
          <label htmlFor="invite-link" className="sr-only">
            {t("linkLabel")}
          </label>
          <input
            ref={linkRef}
            id="invite-link"
            data-testid="family-invite-link"
            readOnly
            value={invite.url}
            onFocus={(e) => e.currentTarget.select()}
            className="block h-12 w-full rounded-xl border border-input bg-card px-3 font-mono text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="h-11 rounded-xl px-4" onClick={copy}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? t("copiedShort") : t("copy")}
            </Button>
            {canShare && (
              <Button type="button" variant="outline" className="h-11 rounded-xl px-4" onClick={share}>
                <Share2 className="size-4" aria-hidden />
                {t("share")}
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <figure className="flex shrink-0 flex-col items-center gap-2 self-center sm:self-start">
            <div className="rounded-xl border bg-white p-2.5">
              <QRCodeSVG value={invite.url} size={152} level="M" marginSize={1} fgColor="#2b1b12" title={t("qrTitle")} />
            </div>
            <figcaption className="max-w-[11rem] text-center text-xs text-muted-foreground">{t("qrNote")}</figcaption>
          </figure>
          <div className="min-w-0 space-y-3">
            <p className="flex gap-2 text-sm leading-relaxed">
              <Send className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span>{t("sendNote")}</span>
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">{t("onceNote", { date: invite.expiresText })}</p>
          </div>
        </div>
        <Button type="button" variant="outline" className="h-11 rounded-xl px-4" onClick={() => setInvite(null)}>
          {t("doneButton")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-[15px] font-medium">{t("relationLabel")}</legend>
        <div className="flex flex-wrap gap-2">
          {GUARDIAN_RELATIONS.map((r) => {
            const on = relation === r;
            return (
              <label
                key={r}
                className={cn(
                  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 px-4 text-[15px] font-medium transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                  on ? "border-primary bg-peach-soft" : "border-border bg-background hover:border-primary/40",
                )}
              >
                <input
                  type="radio"
                  name={`invite-relation-${childId}`}
                  value={r}
                  checked={on}
                  onChange={() => setRelation(r)}
                  className="size-4 accent-[var(--primary)]"
                />
                {t(`relationOptions.${relationKey(r)}`)}
              </label>
            );
          })}
        </div>
      </fieldset>
      <Button type="button" data-testid="family-invite-create" className="h-12 rounded-xl px-5 text-base" onClick={create} disabled={pending}>
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Link2 className="size-5" aria-hidden />}
        {pending ? t("creating") : t("create")}
      </Button>
      <p className="text-sm text-muted-foreground">{t("sendNoteShort")}</p>
    </div>
  );
}
