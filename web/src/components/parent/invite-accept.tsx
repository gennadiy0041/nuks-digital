"use client";

import { useActionState, useMemo } from "react";
import { CircleCheck, Loader2, LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { acceptInviteAction, signOutForInviteAction } from "@/app/invite/parent/[token]/actions";
import { FormAlert } from "@/components/marketing/form-field";

/** Приглашение для вошедшего пользователя: «Принять приглашение» или «Это не я — выйти». */
export function InviteAccept({ token, name, email }: { token: string; name: string; email: string }) {
  const t = useTranslations("parent.invite");
  const accept = useMemo(() => acceptInviteAction.bind(null, token), [token]);
  const signOut = useMemo(() => signOutForInviteAction.bind(null, token), [token]);
  const [state, action, pending] = useActionState<{ ok: false; error: string } | null, FormData>(accept, null);

  return (
    <div className="space-y-4">
      <p className="rounded-2xl bg-secondary/70 px-4 py-3 text-[15px] leading-relaxed">
        {t("signedInAs", { name, email })}
      </p>
      <FormAlert message={state?.error} />
      <form action={action}>
        <button
          type="submit"
          disabled={pending}
          data-testid="invite-accept"
          className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-lg font-semibold text-primary-foreground shadow-[0_10px_24px_-14px_rgba(168,83,58,0.9)] transition-colors hover:bg-primary-hover disabled:opacity-70"
        >
          {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <CircleCheck className="size-5" aria-hidden />}
          {t("accept")}
        </button>
      </form>
      <form action={signOut} className="text-center">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-[15px] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <LogOut className="size-4" aria-hidden />
          {t("notMe")}
        </button>
      </form>
    </div>
  );
}
