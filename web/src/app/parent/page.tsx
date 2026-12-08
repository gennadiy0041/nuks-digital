import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ChevronRight, ShieldOff } from "lucide-react";
import { CoachImage } from "@/components/coach-image";
import { getParentT } from "@/components/parent/intl";
import { auth } from "@/lib/auth";
import { getAuthContext } from "@/lib/auth/context";
import { getParentContext } from "@/lib/auth/parent";
import { COACHES, isCoachKey } from "@/lib/coaches";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getParentT("meta");
  return { title: t("title") };
}

/**
 * /parent: единственный ребёнок → сразу его страница, несколько → список.
 * Вошедший без доступа к детям (доступ закрыли, данные удалили) видит объяснение, а не страницу входа по кругу.
 */
export default async function ParentHomePage() {
  const ctx = await getParentContext();
  if (!ctx) {
    if (await getAuthContext()) redirect("/app");
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) redirect("/login?next=/parent");
    const t = await getParentT("noAccess");
    return (
      <div className="felt mx-auto flex max-w-xl flex-col items-center gap-4 rounded-3xl border border-[#ead3bd] bg-peach-soft px-6 py-10 text-center">
        <div className="w-28" aria-hidden>
          <CoachImage coach="owl" alt="" sizes="112px" priority />
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight">{t("title")}</h1>
        <p className="max-w-md leading-relaxed">{t("text")}</p>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{t("staffHint")}</p>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldOff className="size-4" aria-hidden />
          {t("signedInAs", { email: session.user.email })}
        </p>
      </div>
    );
  }

  if (ctx.children.length === 1) redirect(`/parent/children/${ctx.children[0]!.childId}`);

  const t = await getParentT("list");
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      <ul className="space-y-3">
        {ctx.children.map((c) => {
          const coach = isCoachKey(c.coach) ? c.coach : "bear";
          return (
            <li key={c.childId}>
              <Link
                href={`/parent/children/${c.childId}`}
                className="flex min-h-20 items-center gap-4 rounded-3xl border bg-card p-4 shadow-xs transition-colors hover:border-primary/40 hover:bg-peach-soft/50"
              >
                <span className="size-14 shrink-0 overflow-hidden rounded-full" style={{ backgroundColor: COACHES[coach].soft }}>
                  <CoachImage coach={coach} variant="avatar" sizes="56px" alt="" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-bold tracking-tight break-words">{c.displayName}</span>
                  <span className="block text-sm text-muted-foreground">{c.organizationName}</span>
                  {c.status === "stopped" && <span className="mt-1 block text-sm font-medium text-destructive">{t("stopped")}</span>}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
