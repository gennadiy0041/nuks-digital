import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getParentT, ParentIntlScope } from "@/components/parent/intl";
import { ParentFooter, ParentHeader } from "@/components/parent/shell";

export async function generateMetadata(): Promise<Metadata> {
  const [t, tc] = await Promise.all([getParentT("meta"), getTranslations("common")]);
  return {
    title: { default: t("invite"), template: `%s · ${tc("appName")}` },
    robots: { index: false, follow: false },
    // Токен приглашения — в адресе страницы: не отдаём его в Referer даже своим страницам.
    referrer: "no-referrer",
  };
}

/** Страница приглашения родителя: та же тёплая оболочка, что у кабинета родителя, без меню. */
export default async function InviteLayout({ children }: { children: React.ReactNode }) {
  const t = await getParentT("shell");
  return (
    <ParentIntlScope namespaces={["common", "parent.common", "parent.invite"]}>
      <div className="flex min-h-dvh flex-col bg-background">
        <a
          href="#main"
          className="sr-only z-50 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {t("skipLink")}
        </a>
        <ParentHeader homeHref="/" signedIn={false} />
        <main id="main" tabIndex={-1} className="felt flex-1 bg-peach-soft outline-none">
          {children}
        </main>
        <ParentFooter />
      </div>
    </ParentIntlScope>
  );
}
