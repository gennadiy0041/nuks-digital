import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/marketing/auth-shell";
import { textLink } from "@/components/marketing/ui";
import { getAuthContext } from "@/lib/auth/context";
import { RegisterForm } from "./register-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.meta");
  return { title: t("registerTitle"), description: t("registerDescription"), alternates: { canonical: "/register" } };
}

/** Регистрация центра или частного специалиста → сразу в кабинет. */
export default async function RegisterPage() {
  const ctx = await getAuthContext().catch(() => null);
  if (ctx) redirect("/app");

  const t = await getTranslations("marketing.register");
  return (
    <AuthShell
      coach="fox"
      width="lg"
      title={t("title")}
      subtitle={t("subtitle")}
      below={
        <p>
          {t("haveAccount")}{" "}
          <Link href="/login" className={textLink}>
            {t("login")}
          </Link>
        </p>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
