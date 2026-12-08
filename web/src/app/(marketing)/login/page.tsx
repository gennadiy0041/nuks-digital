import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/marketing/auth-shell";
import { textLink } from "@/components/marketing/ui";
import { getAuthContext } from "@/lib/auth/context";
import { safeNextPath } from "../_lib/next-path";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.meta");
  return { title: t("loginTitle"), description: t("loginDescription"), alternates: { canonical: "/login" } };
}

/** Вход. ?next= принимается только для путей кабинета (/app…). Уже вошедших сразу ведём в кабинет. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const sp = await searchParams;
  const next = safeNextPath(Array.isArray(sp.next) ? sp.next[0] : sp.next);
  const ctx = await getAuthContext().catch(() => null);
  if (ctx) redirect(next ?? "/app");

  const t = await getTranslations("marketing.login");
  return (
    <AuthShell
      coach="owl"
      title={t("title")}
      subtitle={next ? t("nextNote") : t("subtitle")}
      below={
        <>
          <p>
            {t("noAccount")}{" "}
            <Link href="/register" className={textLink}>
              {t("register")}
            </Link>
          </p>
          <p>
            {t("tryDemo")}{" "}
            <Link href="/demo" className={textLink}>
              {t("demo")}
            </Link>
          </p>
        </>
      }
    >
      <LoginForm next={next} />
    </AuthShell>
  );
}
