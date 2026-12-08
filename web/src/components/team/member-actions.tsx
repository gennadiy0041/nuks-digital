"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeftRight, Loader2, ShieldCheck, UserMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { changeMemberRoleAction, removeMemberAction } from "@/app/app/team/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

type Role = "owner" | "admin" | "member";

export interface MemberActionsProps {
  member: {
    id: string;
    name: string;
    role: Role;
    children: { id: string; displayName: string; status: string }[];
  };
  /** Роли, которые может назначать текущий руководитель. */
  roleOptions: Role[];
}

/** Кнопки «Изменить роль» и «Убрать из команды» в карточке специалиста (себя и чужого руководителя не показываем). */
export function MemberActions({ member, roleOptions }: MemberActionsProps) {
  const t = useTranslations("team");
  const [roleOpen, setRoleOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [role, setRole] = useState<Role>(member.role);
  const [pending, startTransition] = useTransition();
  const blocked = member.children.length > 0;

  function openRole() {
    setRole(member.role);
    setRoleOpen(true);
  }

  function saveRole() {
    startTransition(async () => {
      const res = await changeMemberRoleAction(member.id, role);
      if (res.ok) {
        setRoleOpen(false);
        if (res.changed) toast.success(t("members.roleSaved", { name: member.name, role: t(`roles.${role}`) }));
      } else {
        toast.error(res.error);
      }
    });
  }

  function remove(e: React.MouseEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await removeMemberAction(member.id);
      if (res.ok) {
        setRemoveOpen(false);
        toast.success(t("members.removed", { name: member.name }));
      } else {
        toast.error(res.error);
      }
    });
  }

  // Назначить руководителем может только руководитель; если текущая роль не в списке — показываем её тоже (выбрать нельзя).
  const options: Role[] = roleOptions.includes(member.role) ? roleOptions : [member.role, ...roleOptions];

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-11 rounded-xl px-4"
        data-testid="team-member-role"
        aria-label={t("members.changeRoleFor", { name: member.name })}
        onClick={openRole}
      >
        <ShieldCheck className="size-4" aria-hidden />
        {t("members.changeRole")}
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="h-11 rounded-xl px-4 text-destructive hover:bg-danger-soft hover:text-destructive"
        data-testid="team-member-remove"
        aria-label={t("members.removeFor", { name: member.name })}
        onClick={() => setRemoveOpen(true)}
      >
        <UserMinus className="size-4" aria-hidden />
        {t("members.remove")}
      </Button>

      <Dialog open={roleOpen} onOpenChange={(o) => !pending && setRoleOpen(o)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle className="leading-snug">{t("members.roleDialogTitle", { name: member.name })}</DialogTitle>
            <DialogDescription>{t("members.roleDialogText")}</DialogDescription>
          </DialogHeader>
          <RadioGroup
            value={role}
            onValueChange={(v) => setRole(v as Role)}
            aria-label={t("members.changeRoleFor", { name: member.name })}
            className="gap-2"
          >
            {options.map((r) => {
              const id = `role-${member.id}-${r}`;
              const disabled = !roleOptions.includes(r);
              return (
                <label
                  key={r}
                  htmlFor={id}
                  className={cn(
                    "flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border-2 border-border bg-card p-3.5 transition-colors hover:border-[#d9b99c] has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-peach-soft",
                    disabled && "cursor-not-allowed opacity-60",
                  )}
                >
                  <RadioGroupItem id={id} value={r} disabled={disabled} className="mt-0.5 size-5" />
                  <span className="min-w-0">
                    <span className="block font-semibold leading-tight">{t(`roleTitles.${r}`)}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{t(`roleHints.${r}`)}</span>
                  </span>
                </label>
              );
            })}
          </RadioGroup>
          {!roleOptions.includes("owner") && <p className="text-sm text-muted-foreground">{t("members.roleOwnerNote")}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => setRoleOpen(false)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              className="h-11 rounded-xl"
              data-testid="team-member-role-save"
              onClick={saveRole}
              disabled={pending || role === member.role}
            >
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {pending ? t("members.roleSaving") : t("members.roleSave")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {blocked ? (
        <Dialog open={removeOpen} onOpenChange={setRemoveOpen}>
          <DialogContent className="rounded-2xl">
            <DialogHeader>
              <DialogTitle className="leading-snug">{t("members.blockedTitle")}</DialogTitle>
              <DialogDescription className="leading-relaxed">{t("members.blockedText", { name: member.name })}</DialogDescription>
            </DialogHeader>
            <ul className="divide-y rounded-xl border" data-testid="team-member-blocked-children">
              {member.children.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-3.5 py-2">
                  <span className="min-w-0">
                    <span className="font-medium">{c.displayName}</span>
                    {c.status !== "active" && (
                      <span className="ml-2 text-sm text-muted-foreground">
                        {c.status === "archived" ? t("members.status.archived") : t("members.status.stopped")}
                      </span>
                    )}
                  </span>
                  <Button asChild variant="outline" className="h-11 shrink-0 rounded-xl px-3">
                    <Link
                      href={`/app/team/transfer?child=${encodeURIComponent(c.id)}`}
                      aria-label={t("members.transferChild", { child: c.displayName })}
                    >
                      <ArrowLeftRight className="size-4" aria-hidden />
                      {t("members.transfer")}
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => setRemoveOpen(false)}>
                {t("common.close")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : (
        <AlertDialog open={removeOpen} onOpenChange={(o) => !pending && setRemoveOpen(o)}>
          <AlertDialogContent className="rounded-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="leading-snug">{t("members.removeTitle", { name: member.name })}</AlertDialogTitle>
              <AlertDialogDescription className="leading-relaxed">{t("members.removeText")}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 rounded-xl" disabled={pending}>
                {t("common.cancel")}
              </AlertDialogCancel>
              <AlertDialogAction
                className="h-11 rounded-xl bg-destructive text-white hover:bg-destructive/90"
                data-testid="team-member-remove-confirm"
                onClick={remove}
                disabled={pending}
              >
                {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {pending ? t("members.removing") : t("members.removeConfirm")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
